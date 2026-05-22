import express from "express";
import path from "path";
import crypto from "crypto";
import { createServer as createViteServer } from "vite";

// Base64url encoding helper
function base64UrlEncode(str: string | Buffer): string {
  const buf = typeof str === "string" ? Buffer.from(str) : str;
  return buf
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

// Kling AI JWT generation signature using HS256 with Secret Key and Access Key (as issue 'iss')
function generateKlingJWT(accessKey: string, secretKey: string): string {
  const header = {
    alg: "HS256",
    typ: "JWT"
  };
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: accessKey,
    iat: now - 30, // subtract 30 seconds for time-drift tolerances
    nbf: now - 30, // define not-before-time to satisfy validations
    exp: now + 3600 // 1 hour expiration
  };
  const stringifiedHeader = base64UrlEncode(JSON.stringify(header));
  const stringifiedPayload = base64UrlEncode(JSON.stringify(payload));
  
  const signature = crypto
    .createHmac("sha256", secretKey)
    .update(`${stringifiedHeader}.${stringifiedPayload}`)
    .digest();
  
  const stringifiedSignature = base64UrlEncode(signature);
  return `${stringifiedHeader}.${stringifiedPayload}.${stringifiedSignature}`;
}

// Upload a base64 encoded local image to tmpfiles.org to acquire a public HTTP URL
async function uploadToTmpfiles(base64Data: string): Promise<string> {
  const match = base64Data.match(/^data:image\/([a-zA-Z0-9]+);base64,(.+)$/);
  if (!match) {
    throw new Error("Invalid base64 image format");
  }
  const ext = match[1];
  const payloadBase64 = match[2];
  const buffer = Buffer.from(payloadBase64, "base64");
  
  const blob = new Blob([buffer], { type: `image/${ext}` });
  const file = new File([blob], `image.${ext}`, { type: `image/${ext}` });
  
  const formData = new FormData();
  formData.append("file", file);
  
  console.log(`Uploading ${ext} file of size ${buffer.length} bytes to tmpfiles.org...`);
  const res = await fetch("https://tmpfiles.org/api/v1/upload", {
    method: "POST",
    body: formData
  });
  
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Upload failed with status ${res.status}: ${text}`);
  }
  
  const json = await res.json() as any;
  if (!json?.data?.url) {
    throw new Error("Upload response missing url");
  }
  
  // Translate tmpfiles.org url to its direct download URL
  const directUrl = json.data.url.replace("https://tmpfiles.org/", "https://tmpfiles.org/dl/");
  console.log("Acquired direct public URL:", directUrl);
  return directUrl;
}

async function startServer() {
  const app = express();
  const PORT = 3000;
  
  // Set json body parsing with custom 50MB size limit to parse large base64 images
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  
  // Handle uploading of images standalone
  app.post("/api/upload", async (req, res) => {
    try {
      const { image } = req.body;
      if (!image) {
        res.status(400).json({ error: "Missing image data" });
        return;
      }
      
      if (!image.startsWith("data:image/")) {
        // If it isn't base64, assume it is already a public URL or similar
        res.json({ url: image });
        return;
      }
      
      const directUrl = await uploadToTmpfiles(image);
      res.json({ url: directUrl });
    } catch (error: any) {
      console.error("API Upload error:", error);
      res.status(500).json({ error: error?.message || "File upload failed" });
    }
  });

  // Proxy: Text to Video Creation
  app.post("/api/video/text2video", async (req, res) => {
    try {
      const accessKey = req.headers["x-kling-access-key"] as string;
      const secretKey = req.headers["x-kling-secret-key"] as string;
      
      if (!accessKey || !secretKey) {
        res.status(401).json({ error: "Missing Kling AI Access Key or Secret Key in parameters" });
        return;
      }
      
      const { prompt, aspect_ratio, duration, quality } = req.body;
      if (!prompt) {
        res.status(400).json({ error: "Missing text prompt" });
        return;
      }
      
      // Compute JWT bearer token
      const jwtToken = generateKlingJWT(accessKey, secretKey);
      
      // Build body properties
      // Kling API specifications maps:
      // model to "kling1.0" or "kling1.5" (let's use the advanced kling1.5 by default)
      // duration to integer (5 or 10)
      // aspect_ratio to standard (e.g. 16:9, 9:16, 1:1)
      // mode or quality to "standard" or "pro"
      const payload: any = {
        model: "kling1.5",
        prompt,
        aspect_ratio: aspect_ratio || "16:9",
        duration: parseInt(duration) || 5,
        mode: quality || "standard"
      };
      
      console.log("Calling Kling text2video with payload:", payload);
      
      const klingRes = await fetch("https://api.klingai.com/v1/videos/text2video", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${jwtToken}`
        },
        body: JSON.stringify(payload)
      });
      
      const responseData = await klingRes.json() as any;
      console.log("Kling response:", responseData);
      
      if (!klingRes.ok || responseData?.code !== 0) {
        res.status(klingRes.status || 400).json({
          error: responseData?.message || `Kling API error (code: ${responseData?.code})`
        });
        return;
      }
      
      res.json(responseData);
    } catch (error: any) {
      console.error("text2video error:", error);
      res.status(500).json({ error: error?.message || "Server proxy error" });
    }
  });

  // Proxy: Image to Video (also handles Frame to Frame)
  app.post("/api/video/image2video", async (req, res) => {
    try {
      const accessKey = req.headers["x-kling-access-key"] as string;
      const secretKey = req.headers["x-kling-secret-key"] as string;
      
      if (!accessKey || !secretKey) {
        res.status(410).json({ error: "Missing Kling AI Access Key or Secret Key" });
        return;
      }
      
      const { prompt, image, image_tail, aspect_ratio, duration, quality } = req.body;
      if (!image) {
        res.status(400).json({ error: "Missing source frame image" });
        return;
      }
      
      // 1. Convert base64 frames to public URLs using tmpfiles upload helper
      let startImageUrl = image;
      if (image.startsWith("data:image/")) {
        startImageUrl = await uploadToTmpfiles(image);
      }
      
      let endImageUrl = image_tail;
      if (image_tail && image_tail.startsWith("data:image/")) {
        endImageUrl = await uploadToTmpfiles(image_tail);
      }
      
      // Generate JWT Bearer Token
      const jwtToken = generateKlingJWT(accessKey, secretKey);
      
      // Build body parameters
      const payload: any = {
        model: "kling1.5",
        prompt: prompt || "", // Motion prompt is optional but supported
        image: startImageUrl,
        aspect_ratio: aspect_ratio || "16:9",
        duration: parseInt(duration) || 5,
        mode: quality || "standard"
      };
      
      // If end frame is present, this is a Frame-to-Frame request
      if (endImageUrl) {
        payload.image_tail = endImageUrl;
        // In Frame to Frame, let's enforce a default matching ratio or duration if not specified
      }
      
      console.log("Calling Kling image2video with payload:", payload);
      
      const klingRes = await fetch("https://api.klingai.com/v1/videos/image2video", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${jwtToken}`
        },
        body: JSON.stringify(payload)
      });
      
      const responseData = await klingRes.json() as any;
      console.log("Kling response:", responseData);
      
      if (!klingRes.ok || responseData?.code !== 0) {
        res.status(klingRes.status || 400).json({
          error: responseData?.message || `Kling API error (code: ${responseData?.code})`
        });
        return;
      }
      
      res.json(responseData);
    } catch (error: any) {
      console.error("image2video error:", error);
      res.status(500).json({ error: error?.message || "Server proxy error" });
    }
  });

  // Proxy: Get Task Results status check
  app.get("/api/video/status", async (req, res) => {
    try {
      const accessKey = req.headers["x-kling-access-key"] as string;
      const secretKey = req.headers["x-kling-secret-key"] as string;
      const taskId = req.query.task_id as string;
      const endpoint = (req.headers["x-kling-endpoint"] as string) || "text2video"; // text2video or image2video
      
      if (!accessKey || !secretKey) {
        res.status(401).json({ error: "Missing authentication keys" });
        return;
      }
      if (!taskId) {
        res.status(400).json({ error: "Missing task_id" });
        return;
      }
      
      const jwtToken = generateKlingJWT(accessKey, secretKey);
      
      // Kling status polling URL: GET /v1/videos/{endpoint}/results?task_id=...
      const resultsUrl = `https://api.klingai.com/v1/videos/${endpoint}/results?task_id=${taskId}`;
      console.log(`Polling status from Kling API: ${resultsUrl}`);
      
      const klingRes = await fetch(resultsUrl, {
        method: "GET",
        headers: {
          "Authorization": `Bearer ${jwtToken}`
        }
      });
      
      const responseData = await klingRes.json() as any;
      if (!klingRes.ok || responseData?.code !== 0) {
        res.status(klingRes.status || 400).json({
          error: responseData?.message || `Failed to poll task status (code: ${responseData?.code})`
        });
        return;
      }
      
      res.json(responseData);
    } catch (error: any) {
      console.error("video status polling error:", error);
      res.status(500).json({ error: error?.message || "Server query error" });
    }
  });

  // Vite middleware client routing
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
    console.log("Vite development server middleware loaded.");
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
    console.log("Serving compiled production client artifacts.");
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Full-Stack dev server is actively listening on http://localhost:${PORT}`);
  });
}

startServer();
