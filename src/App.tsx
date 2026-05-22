import React, { useState, useEffect, useRef } from "react";
import { 
  Video, 
  Image as ImageIcon, 
  Layers, 
  Settings, 
  Upload, 
  Loader2, 
  Download, 
  AlertTriangle, 
  CheckCircle, 
  Eye, 
  EyeOff, 
  Trash2, 
  Play, 
  History, 
  ExternalLink,
  RefreshCw,
  Sparkles
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { TabType, SettingsType, VideoTaskResult, GenerationStatus } from "./types";

const INITIAL_SETTINGS: SettingsType = {
  klingAccessKey: "",
  klingSecretKey: "",
  falAiApiKey: ""
};

// Preset prompts for quick-starts
const PRESET_PROMPTS = [
  "A majestic flying dragon soaring through storm clouds, realistic cinematic 4k",
  "Cyberpunk street with glowing neon lights, rain pouring, reflections on dark pavements, highly detailed",
  "Close up of an adorable golden retriever puppy wearing astronaut helmet, floating gracefully in deep space, cosmic lights",
  "Timelapse of a futuristic blooming alien flora in a bioluminescent jungle, fantasy octane render"
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabType>("text2video");
  const [settings, setSettings] = useState<SettingsType>(INITIAL_SETTINGS);
  
  // Settings view helpers
  const [showSecretKey, setShowSecretKey] = useState(false);
  const [showFalKey, setShowFalKey] = useState(false);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState(false);

  // TEXT TO VIDEO state
  const [textPrompt, setTextPrompt] = useState("");
  const [textDuration, setTextDuration] = useState<number>(5);
  const [textRatio, setTextRatio] = useState<string>("16:9");
  const [textQuality, setTextQuality] = useState<"standard" | "pro">("standard");
  const [textStatus, setTextStatus] = useState<GenerationStatus>("idle");
  const [textError, setTextError] = useState<string | null>(null);
  const [textResultVideo, setTextResultVideo] = useState<string | null>(null);
  const [textTaskId, setTextTaskId] = useState<string | null>(null);

  // IMAGE TO VIDEO state
  const [imageFile, setImageFile] = useState<string | null>(null); // base64 representation
  const [motionPrompt, setMotionPrompt] = useState("");
  const [imageDuration, setImageDuration] = useState<number>(5);
  const [imageRatio, setImageRatio] = useState<string>("16:9");
  const [imageQuality, setImageQuality] = useState<"standard" | "pro">("standard");
  const [imageStatus, setImageStatus] = useState<GenerationStatus>("idle");
  const [imageError, setImageError] = useState<string | null>(null);
  const [imageResultVideo, setImageResultVideo] = useState<string | null>(null);
  const [imageTaskId, setImageTaskId] = useState<string | null>(null);

  // FRAME TO FRAME state
  const [startImageFile, setStartImageFile] = useState<string | null>(null);
  const [endImageFile, setEndImageFile] = useState<string | null>(null);
  const [framePrompt, setFramePrompt] = useState("");
  const [frameDuration, setFrameDuration] = useState<number>(5);
  const [frameRatio, setFrameRatio] = useState<string>("16:9");
  const [frameQuality, setFrameQuality] = useState<"standard" | "pro">("standard");
  const [frameStatus, setFrameStatus] = useState<GenerationStatus>("idle");
  const [frameError, setFrameError] = useState<string | null>(null);
  const [frameResultVideo, setFrameResultVideo] = useState<string | null>(null);
  const [frameTaskId, setFrameTaskId] = useState<string | null>(null);

  // Task list history (restored from localStorage)
  const [taskHistory, setTaskHistory] = useState<VideoTaskResult[]>([]);

  // Polling intervals register
  const pollingRef = useRef<{ [id: string]: NodeJS.Timeout }>({});

  // Fetch saved settings and context history on mount
  useEffect(() => {
    try {
      const savedAccess = localStorage.getItem("kling_access_key") || "";
      const savedSecret = localStorage.getItem("kling_secret_key") || "";
      const savedFal = localStorage.getItem("fal_api_key") || "";
      
      setSettings({
        klingAccessKey: savedAccess,
        klingSecretKey: savedSecret,
        falAiApiKey: savedFal
      });
      
      const savedHistory = localStorage.getItem("video_tasks_history");
      if (savedHistory) {
        setTaskHistory(JSON.parse(savedHistory));
      }
    } catch (e) {
      console.error("Failed to restore elements from storage", e);
    }
  }, []);

  // Save history helper
  const updateHistory = (newHistory: VideoTaskResult[]) => {
    setTaskHistory(newHistory);
    localStorage.setItem("video_tasks_history", JSON.stringify(newHistory));
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem("kling_access_key", settings.klingAccessKey.trim());
    localStorage.setItem("kling_secret_key", settings.klingSecretKey.trim());
    localStorage.setItem("fal_api_key", settings.falAiApiKey.trim());
    
    setSettingsSavedMsg(true);
    setTimeout(() => setSettingsSavedMsg(false), 3000);
  };

  const clearCredentials = () => {
    setSettings({ klingAccessKey: "", klingSecretKey: "", falAiApiKey: "" });
    localStorage.removeItem("kling_access_key");
    localStorage.removeItem("kling_secret_key");
    localStorage.removeItem("fal_api_key");
  };

  // Helper: check if credentials exist
  const areKeysConfigured = () => {
    return settings.klingAccessKey.trim() !== "" && settings.klingSecretKey.trim() !== "";
  };

  // Base64 file reader utility
  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>, setter: (val: string | null) => void) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    // Warn if too large (restrict client-side to 10MB approx for smooth encoding)
    if (file.size > 10 * 1024 * 1024) {
      alert("Image size should be less than 10MB to avoid upload lags.");
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setter(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  // Generate generic task representation
  const registerNewTask = (
    taskId: string, 
    type: VideoTaskResult["type"], 
    prompt: string, 
    duration: number, 
    ratio: string
  ): VideoTaskResult => {
    const newTask: VideoTaskResult = {
      taskId,
      type,
      prompt,
      status: "submitted",
      duration,
      aspectRatio: ratio,
      createdAt: Date.now()
    };
    
    const upToDate = [newTask, ...taskHistory];
    updateHistory(upToDate);
    return newTask;
  };

  // Safe task status updating helper
  const updateTaskInHistory = (taskId: string, partial: Partial<VideoTaskResult>) => {
    const next = taskHistory.map((t) => {
      if (t.taskId === taskId) {
        return { ...t, ...partial };
      }
      return t;
    });
    updateHistory(next);
  };

  // Delete task from history
  const deleteTask = (taskId: string) => {
    // If polling has this task_id, clear it
    if (pollingRef.current[taskId]) {
      clearInterval(pollingRef.current[taskId]);
      delete pollingRef.current[taskId];
    }
    const filtered = taskHistory.filter((t) => t.taskId !== taskId);
    updateHistory(filtered);
  };

  // Poller launcher
  const initiateTaskPolling = (taskId: string, type: "text2video" | "image2video") => {
    if (pollingRef.current[taskId]) return;
    
    let counter = 0;
    const intervalId = setInterval(async () => {
      counter++;
      // Limit to 40 retries (approx 3.3 minutes at 5s interval)
      if (counter > 40) {
        clearInterval(intervalId);
        delete pollingRef.current[taskId];
        updateTaskInHistory(taskId, { status: "failed", errorMessage: "Polling timeout after 3 minutes. Verify on server later." });
        
        // Update local app state too if matches
        if (textTaskId === taskId) {
          setTextStatus("failed");
          setTextError("Task timed out. However, you can check history logs.");
        } else if (imageTaskId === taskId) {
          setImageStatus("failed");
          setImageError("Task timed out.");
        } else if (frameTaskId === taskId) {
          setFrameStatus("failed");
          setFrameError("Task timed out.");
        }
        return;
      }

      try {
        console.log(`Polling status of task ${taskId}... Attempt ${counter}`);
        const res = await fetch(`/api/video/status?task_id=${taskId}`, {
          method: "GET",
          headers: {
            "x-kling-access-key": settings.klingAccessKey.trim(),
            "x-kling-secret-key": settings.klingSecretKey.trim(),
            "x-kling-endpoint": type
          }
        });

        if (!res.ok) {
          // If 401/400 etc, do not stop poll immediately because server might be restarting or drifting,
          // but logging is helpful.
          console.warn("Poll response error", res.status);
          return;
        }

        const resData = await res.json();
        const taskStatus = resData?.data?.task_status; // submitted, processing, succeeded, failed
        const vUrl = resData?.data?.task_result?.videos?.[0]?.url || resData?.data?.task_result?.video;

        console.log(`Task ${taskId} status: ${taskStatus}`);

        if (taskStatus === "succeeded") {
          clearInterval(intervalId);
          delete pollingRef.current[taskId];
          
          updateTaskInHistory(taskId, { status: "succeeded", videoUrl: vUrl });
          
          // Apply to the active screens
          if (textTaskId === taskId) {
            setTextStatus("succeeded");
            setTextResultVideo(vUrl);
          } else if (imageTaskId === taskId) {
            setImageStatus("succeeded");
            setImageResultVideo(vUrl);
          } else if (frameTaskId === taskId) {
            setFrameStatus("succeeded");
            setFrameResultVideo(vUrl);
          }
        } else if (taskStatus === "failed") {
          clearInterval(intervalId);
          delete pollingRef.current[taskId];
          
          const errMsg = resData?.data?.task_status_msg || "Generation failed on Kling Server";
          updateTaskInHistory(taskId, { status: "failed", errorMessage: errMsg });
          
          if (textTaskId === taskId) {
            setTextStatus("failed");
            setTextError(errMsg);
          } else if (imageTaskId === taskId) {
            setImageStatus("failed");
            setImageError(errMsg);
          } else if (frameTaskId === taskId) {
            setFrameStatus("failed");
            setFrameError(errMsg);
          }
        } else {
          // It is still submitted or processing, update state log in background
          updateTaskInHistory(taskId, { status: "processing" });
        }
      } catch (err: any) {
        console.error("Status polling failed client-side", err);
      }
    }, 5000); // 5 seconds polling increment

    pollingRef.current[taskId] = intervalId;
  };

  // Reactivate pending polls on list changes or refresh
  useEffect(() => {
    // Poll any tasks in localStorage that aren't finalized
    taskHistory.forEach((task) => {
      if (task.status === "submitted" || task.status === "processing") {
        const queryEndpoint = task.type === "text2video" ? "text2video" : "image2video";
        initiateTaskPolling(task.taskId, queryEndpoint);
      }
    });

    return () => {
      // Clear all polls on unmount
      Object.values(pollingRef.current).forEach((intervalId: any) => clearInterval(intervalId));
    };
  }, [taskHistory.length]);

  // ACTION 1: TEXT-TO-VIDEO GENERATION
  const generateTextToVideo = async () => {
    if (!areKeysConfigured()) {
      setActiveTab("settings");
      alert("Please input and save your Kling Credentials in Settings to generate video.");
      return;
    }
    if (!textPrompt.trim()) {
      setTextError("Please write a text description first.");
      return;
    }

    setTextStatus("generating");
    setTextError(null);
    setTextResultVideo(null);
    setTextTaskId(null);

    try {
      console.log("Submitting Text to Video...");
      const response = await fetch("/api/video/text2video", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-kling-access-key": settings.klingAccessKey.trim(),
          "x-kling-secret-key": settings.klingSecretKey.trim()
        },
        body: JSON.stringify({
          prompt: textPrompt,
          duration: textDuration,
          aspect_ratio: textRatio,
          quality: textQuality
        })
      });

      const data = await response.json();
      if (!response.ok || data.code !== 0) {
        throw new Error(data.error || data.message || "Failed to initialize Kling Generation");
      }

      const taskId = data?.data?.task_id;
      if (!taskId) {
        throw new Error("Kling API succeeded but returned no task_id");
      }

      setTextTaskId(taskId);
      setTextStatus("polling");
      
      // Add task and start checking
      registerNewTask(taskId, "text2video", textPrompt, textDuration, textRatio);
      initiateTaskPolling(taskId, "text2video");

    } catch (error: any) {
      console.error("Text-to-Video generation error:", error);
      setTextStatus("failed");
      setTextError(error?.message || "An unexpected error occurred during generation request.");
    }
  };

  // ACTION 2: IMAGE-TO-VIDEO GENERATION
  const generateImageToVideo = async () => {
    if (!areKeysConfigured()) {
      setActiveTab("settings");
      alert("Please input and save your Kling Credentials in Settings to generate video.");
      return;
    }
    if (!imageFile) {
      setImageError("Please upload an image first.");
      return;
    }

    setImageStatus("uploading");
    setImageError(null);
    setImageResultVideo(null);
    setImageTaskId(null);

    try {
      const summaryPrompt = motionPrompt.trim() || "Dynamic organic motion, natural simulation";
      console.log("Submitting Image to Video...");
      
      const response = await fetch("/api/video/image2video", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-kling-access-key": settings.klingAccessKey.trim(),
          "x-kling-secret-key": settings.klingSecretKey.trim()
        },
        body: JSON.stringify({
          prompt: summaryPrompt,
          image: imageFile,
          duration: imageDuration,
          aspect_ratio: imageRatio,
          quality: imageQuality
        })
      });

      const data = await response.json();
      if (!response.ok || data.code !== 0) {
        throw new Error(data.error || data.message || "Failed to initialize Kling Image generation");
      }

      const taskId = data?.data?.task_id;
      if (!taskId) {
        throw new Error("Kling API succeeded but returned no task_id");
      }

      setImageTaskId(taskId);
      setImageStatus("polling");
      
      // Register task
      registerNewTask(taskId, "image2video", `[Image] ${summaryPrompt}`, imageDuration, imageRatio);
      initiateTaskPolling(taskId, "image2video");

    } catch (error: any) {
      console.error("Image-to-Video generation error:", error);
      setImageStatus("failed");
      setImageError(error?.message || "An unexpected error occurred during generation request.");
    }
  };

  // ACTION 3: FRAME-TO-FRAME GENERATION
  const generateFrameToFrame = async () => {
    if (!areKeysConfigured()) {
      setActiveTab("settings");
      alert("Please input and save your Kling Credentials in Settings to generate video.");
      return;
    }
    if (!startImageFile || !endImageFile) {
      setFrameError("Please upload both a start frame image and an end frame image.");
      return;
    }

    setFrameStatus("uploading");
    setFrameError(null);
    setFrameResultVideo(null);
    setFrameTaskId(null);

    try {
      const jointPrompt = framePrompt.trim() || "Smooth transition from start image to end image";
      console.log("Submitting Frame to Frame transition...");
      
      const response = await fetch("/api/video/image2video", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-kling-access-key": settings.klingAccessKey.trim(),
          "x-kling-secret-key": settings.klingSecretKey.trim()
        },
        body: JSON.stringify({
          prompt: jointPrompt,
          image: startImageFile,
          image_tail: endImageFile,
          duration: frameDuration,
          aspect_ratio: frameRatio,
          quality: frameQuality
        })
      });

      const data = await response.json();
      if (!response.ok || data.code !== 0) {
        throw new Error(data.error || data.message || "Failed to initialize Kling transition API");
      }

      const taskId = data?.data?.task_id;
      if (!taskId) {
        throw new Error("Kling API succeeded but returned no task_id");
      }

      setFrameTaskId(taskId);
      setFrameStatus("polling");
      
      // Store in work tracker 
      registerNewTask(taskId, "frame2frame", `[Transition] ${jointPrompt}`, frameDuration, frameRatio);
      initiateTaskPolling(taskId, "image2video"); // uses same image2video status query endpoint on Kling

    } catch (error: any) {
      console.error("Frame-to-Frame generation error:", error);
      setFrameStatus("failed");
      setFrameError(error?.message || "An unexpected error occurred during generation request.");
    }
  };

  return (
    <div id="ai-video-dashboard" className="min-h-screen font-sans">
      
      {/* Elegant Dark Top Banner */}
      <header className="border-b border-white/5 bg-[#090d16]/80 backdrop-blur sticky top-0 z-30 px-4 py-3.5 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3.5">
          <div className="flex items-center gap-3">
            <div className="bg-gradient-to-tr from-blue-500 via-indigo-500 to-purple-600 p-2.5 rounded-xl text-white shadow-lg shadow-blue-500/15">
              <Sparkles className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-white via-slate-200 to-blue-400 bg-clip-text text-transparent">
                KLING AI Workstation
              </h1>
              <p className="text-[10px] text-zinc-500 font-mono tracking-wider">SECURE SANDBOX PROXY ENGINE</p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {!areKeysConfigured() ? (
              <div 
                onClick={() => setActiveTab("settings")}
                className="cursor-pointer flex items-center gap-2 bg-amber-500/5 border border-amber-500/15 text-amber-400/90 px-3 py-1.5 rounded-lg text-xs font-medium"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                <span>Configure Kling Credentials</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 bg-blue-500/10 border border-blue-500/15 text-blue-400 px-3 py-1.5 rounded-lg text-xs font-mono">
                <CheckCircle className="w-3.5 h-3.5 text-blue-300" />
                <span>API Connected</span>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Container Layout */}
      <main className="max-w-4xl w-full mx-auto p-4 sm:p-6 flex-grow flex flex-col gap-6">
        
        {/* Mobile Friendly Tab Switcher Top Navigation */}
        <div className="glass-panel p-1 rounded-xl grid grid-cols-4 select-none">
          <button
            id="tab-btn-text"
            onClick={() => setActiveTab("text2video")}
            className={`py-2.5 px-1 sm:px-3 text-xs sm:text-sm font-medium rounded-lg transition-all flex flex-col sm:flex-row items-center justify-center gap-1.5 ${
              activeTab === "text2video"
                ? "bg-blue-500/10 text-blue-400 border border-blue-500/15 shadow-sm"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-white/5"
            }`}
          >
            <Video className="w-4 h-4" />
            <span className="hidden xs:inline">Text 2 Video</span>
            <span className="xs:hidden">Text</span>
          </button>
          
          <button
            id="tab-btn-image"
            onClick={() => setActiveTab("image2video")}
            className={`py-2.5 px-1 sm:px-3 text-xs sm:text-sm font-medium rounded-lg transition-all flex flex-col sm:flex-row items-center justify-center gap-1.5 ${
              activeTab === "image2video"
                ? "bg-blue-500/10 text-blue-400 border border-blue-500/15 shadow-sm"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-white/5"
            }`}
          >
            <ImageIcon className="w-4 h-4" />
            <span className="hidden xs:inline">Image 2 Video</span>
            <span className="xs:hidden">Image</span>
          </button>
          
          <button
            id="tab-btn-frame"
            onClick={() => setActiveTab("frame2frame")}
            className={`py-2.5 px-1 sm:px-3 text-xs sm:text-sm font-medium rounded-lg transition-all flex flex-col sm:flex-row items-center justify-center gap-1.5 ${
              activeTab === "frame2frame"
                ? "bg-blue-500/10 text-blue-400 border border-blue-500/15 shadow-sm"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-white/5"
            }`}
          >
            <Layers className="w-4 h-4" />
            <span className="hidden xs:inline">Frame 2 Frame</span>
            <span className="xs:hidden">Frame</span>
          </button>
          
          <button
            id="tab-btn-settings"
            onClick={() => setActiveTab("settings")}
            className={`py-2.5 px-1 sm:px-3 text-xs sm:text-sm font-medium rounded-lg transition-all flex flex-col sm:flex-row items-center justify-center gap-1.5 ${
              activeTab === "settings"
                ? "bg-blue-500/10 text-blue-400 border border-blue-500/15 shadow-sm"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-white/5"
            }`}
          >
            <Settings className="w-4 h-4" />
            <span className="hidden xs:inline">Settings</span>
            <span className="xs:hidden font-mono text-[10px]">Setup</span>
          </button>
        </div>

        {/* Dynamic Tab Panel Views */}
        <div className="glass-panel rounded-2xl p-4 sm:p-6 shadow-2xl relative min-h-[300px] flex flex-col justify-between">
          <AnimatePresence mode="wait">
            
            {/* VIEW 1: TEXT-TO-VIDEO */}
            {activeTab === "text2video" && (
              <motion.div
                key="text2video"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex flex-col gap-6"
              >
                <div>
                  <h2 className="text-lg font-semibold text-zinc-100 flex items-center gap-2">
                    <Video className="w-5 h-5 text-blue-400" /> Convert Text Prompt to Video
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1">
                    Describe any creative scene. Kling AI translates natural language into pristine motion.
                  </p>
                </div>

                {/* Prompt input */}
                <div className="flex flex-col gap-2">
                  <label htmlFor="text-prompt-ta" className="text-xs font-semibold text-zinc-300">Text Prompt</label>
                  <textarea
                    id="text-prompt-ta"
                    value={textPrompt}
                    onChange={(e) => setTextPrompt(e.target.value)}
                    placeholder="Describe what you want to see... close up action, panning camera, highly cinematic details..."
                    className="w-full elegant-input rounded-xl p-3.5 text-sm placeholder-zinc-500 min-h-[100px] resize-none"
                    disabled={textStatus === "generating" || textStatus === "polling" || textStatus === "uploading"}
                  />
                  
                  {/* Quick Preset Prompts */}
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <span className="text-[10px] text-zinc-500 font-medium py-1">Quick Ideas:</span>
                    {PRESET_PROMPTS.map((preset, index) => (
                      <button
                        key={index}
                        onClick={() => setTextPrompt(preset)}
                        className="text-[10px] bg-white/5 hover:bg-white/10 text-zinc-300 px-2 py-1 rounded-md max-w-xs truncate overflow-hidden text-left border border-white/5 transition-colors"
                        disabled={textStatus === "generating" || textStatus === "polling" || textStatus === "uploading"}
                        title={preset}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Grid configurations */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Duration Selector */}
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-semibold text-zinc-300">Duration</span>
                    <div className="grid grid-cols-2 bg-slate-950/70 border border-white/5 p-1 rounded-xl gap-1">
                      <button
                        onClick={() => setTextDuration(5)}
                        className={`py-1.5 text-xs font-medium rounded-lg transition-all ${
                          textDuration === 5
                            ? "bg-blue-500/10 text-blue-400 border border-blue-500/15"
                            : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        5 Seconds
                      </button>
                      <button
                        onClick={() => setTextDuration(10)}
                        className={`py-1.5 text-xs font-medium rounded-lg transition-all ${
                          textDuration === 10
                            ? "bg-blue-500/10 text-blue-400 border border-blue-500/15"
                            : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        10 Seconds
                      </button>
                    </div>
                  </div>

                  {/* Aspect Ratio Selector */}
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-semibold text-zinc-300">Aspect Ratio</span>
                    <div className="grid grid-cols-3 bg-slate-950/70 border border-white/5 p-1 rounded-xl gap-1 font-mono">
                      {["16:9", "9:16", "1:1"].map((ratio) => (
                        <button
                          key={ratio}
                          onClick={() => setTextRatio(ratio)}
                          className={`py-1.5 text-xs font-medium rounded-lg transition-all ${
                            textRatio === ratio
                              ? "bg-blue-500/10 text-blue-400 border border-blue-500/15"
                              : "text-zinc-400 hover:text-zinc-200"
                          }`}
                        >
                          {ratio}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Quality Selector */}
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-semibold text-zinc-300">Quality Mode</span>
                    <div className="grid grid-cols-2 bg-slate-950/70 border border-white/5 p-1 rounded-xl gap-1">
                      <button
                        onClick={() => setTextQuality("standard")}
                        className={`py-1.5 text-xs font-medium rounded-lg transition-all ${
                          textQuality === "standard"
                            ? "bg-blue-500/10 text-blue-400 border border-blue-500/15"
                            : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        Standard
                      </button>
                      <button
                        onClick={() => setTextQuality("pro")}
                        className={`py-1.5 text-xs font-medium rounded-lg transition-all ${
                          textQuality === "pro"
                            ? "bg-blue-500/10 text-blue-400 border border-blue-500/15"
                            : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        Pro Mode
                      </button>
                    </div>
                  </div>
                </div>

                {/* Submitting Actions */}
                <div className="mt-4 flex flex-col gap-4">
                  {/* GENERATE ACTION BUTTON */}
                  <button
                    onClick={generateTextToVideo}
                    disabled={textStatus === "generating" || textStatus === "polling" || textStatus === "uploading"}
                    className="w-full btn-primary font-bold p-3.5 rounded-xl text-center md:text-base flex items-center justify-center gap-2 disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
                  >
                    {textStatus === "generating" || textStatus === "polling" || textStatus === "uploading" ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>Kling AI is processing your request...</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-current text-white" />
                        <span>Generate video with Kling AI</span>
                      </>
                    )}
                  </button>

                  {/* LOADING/POLLING WRAPPER */}
                  {(textStatus === "generating" || textStatus === "polling") && (
                    <div className="bg-slate-950/50 border border-white/5 dashboard-loading-card rounded-xl p-6 flex flex-col items-center justify-center gap-3">
                      <Loader2 className="w-9 h-9 text-blue-400 animate-spin" />
                      <div className="text-center">
                        <span className="text-sm font-semibold block text-slate-200">
                          {textStatus === "generating" ? "Submitting task to Kling..." : "Rendering video clip..."}
                        </span>
                        <span className="text-xs text-zinc-500 block mt-1 font-mono">
                          {textTaskId ? `Task ID: ${textTaskId}` : "Awaiting response"}
                        </span>
                        <span className="text-[11px] text-blue-400/90 block mt-2 animate-pulse">
                          This usually takes 1 to 2 minutes. Keeping this screen active is recommended.
                        </span>
                      </div>
                    </div>
                  )}

                  {/* ERROR DISPLAY */}
                  {textError && (
                    <div className="bg-rose-500/5 border border-rose-500/15 text-rose-400 rounded-xl p-4 flex items-start gap-3">
                      <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5 text-rose-500" />
                      <div>
                        <span className="text-sm font-semibold block">Generation Failed</span>
                        <p className="text-xs text-rose-400/90 mt-1">{textError}</p>
                      </div>
                    </div>
                  )}

                  {/* SUCCESS VIDEO PREVIEW */}
                  {textResultVideo && (
                    <div className="bg-slate-950/60 border border-white/5 rounded-xl p-4 flex flex-col gap-3">
                      <span className="text-xs text-zinc-400 block font-mono">Completed Output:</span>
                      <video 
                        src={textResultVideo} 
                        controls 
                        className="w-full h-auto max-h-[360px] rounded-lg border border-white/5 bg-black" 
                        referrerPolicy="no-referrer"
                      />
                      <div className="flex gap-2">
                        <a 
                          href={textResultVideo}
                          download="kling-video.mp4"
                          target="_blank"
                          rel="noreferrer"
                          className="flex-1 bg-white/5 hover:bg-white/10 text-white font-semibold text-center p-2.5 rounded-lg text-xs flex items-center justify-center gap-1.5 transition-colors border border-white/5"
                        >
                          <Download className="w-4 h-4" /> Download Video
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {/* VIEW 2: IMAGE-TO-VIDEO */}
            {activeTab === "image2video" && (
              <motion.div
                key="image2video"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex flex-col gap-6"
              >
                <div>
                  <h2 className="text-lg font-semibold text-zinc-100 flex items-center gap-2">
                    <ImageIcon className="w-5 h-5 text-blue-400" /> Start Frame Image to Video
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1">
                    Animate any beautiful static image into an expressive video clip using Kling AI models.
                  </p>
                </div>

                {/* Upload Section + Preview */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-semibold text-zinc-300">Source Photo Frame</span>
                  
                  {!imageFile ? (
                    <div className="border border-dashed border-white/10 hover:border-blue-500/50 bg-slate-950/50 hover:bg-slate-950/80 rounded-xl p-8 flex flex-col items-center justify-center gap-3 cursor-pointer relative group transition-all">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleLogoUpload(e, setImageFile)}
                        className="absolute inset-0 opacity-0 cursor-pointer"
                      />
                      <div className="bg-white/5 border border-white/10 p-3 rounded-full text-zinc-400 group-hover:text-blue-400 group-hover:bg-blue-500/5 transition-colors">
                        <Upload className="w-5 h-5" />
                      </div>
                      <div className="text-center">
                        <span className="text-xs font-semibold block text-zinc-200">Drag & drop or Click to upload</span>
                        <span className="text-[10px] text-zinc-500 block mt-1">PNG, JPG, WebP up to 10MB</span>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-slate-950/60 border border-white/5 rounded-xl p-4 flex flex-col sm:flex-row gap-4 items-center justify-between">
                      <div className="flex items-center gap-4 w-full sm:w-auto">
                        <img 
                          src={imageFile} 
                          alt="Thumbnail preview" 
                          className="w-16 h-16 object-cover rounded-lg border border-white/10 bg-slate-900"
                        />
                        <div>
                          <span className="text-xs font-semibold text-zinc-200 block">Frame Image Staged</span>
                          <span className="text-[10px] text-zinc-500 block font-mono">Size: Ready to upload</span>
                        </div>
                      </div>
                      <button
                        onClick={() => setImageFile(null)}
                        className="text-xs bg-white/5 border border-white/5 hover:bg-rose-950/30 hover:text-rose-400 hover:border-rose-500/20 text-zinc-400 px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all self-stretch sm:self-auto justify-center cursor-pointer"
                        disabled={imageStatus === "uploading" || imageStatus === "generating" || imageStatus === "polling"}
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Clear Image
                      </button>
                    </div>
                  )}
                </div>

                {/* Motion prompt optional input */}
                <div className="flex flex-col gap-2">
                  <label htmlFor="motion-prompt-ta" className="text-xs font-semibold text-zinc-300">Motion Guidance & Prompt (Optional)</label>
                  <textarea
                    id="motion-prompt-ta"
                    value={motionPrompt}
                    onChange={(e) => setMotionPrompt(e.target.value)}
                    placeholder="Describe how the image elements should move (e.g. hair blowing, wind gust, character walking forward, camera panning left)..."
                    className="w-full elegant-input rounded-xl p-3.5 text-sm placeholder-zinc-500 min-h-[80px] resize-none"
                    disabled={imageStatus === "generating" || imageStatus === "polling" || imageStatus === "uploading"}
                  />
                </div>

                {/* Grid configurations */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Duration Selector */}
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-semibold text-zinc-300">Duration</span>
                    <div className="grid grid-cols-2 bg-slate-950/70 border border-white/5 p-1 rounded-xl gap-1">
                      <button
                        onClick={() => setImageDuration(5)}
                        className={`py-1.5 text-xs font-medium rounded-lg transition-all ${
                          imageDuration === 5
                            ? "bg-blue-500/10 text-blue-400 border border-blue-500/15"
                            : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        5 Seconds
                      </button>
                      <button
                        onClick={() => setImageDuration(10)}
                        className={`py-1.5 text-xs font-medium rounded-lg transition-all ${
                          imageDuration === 10
                            ? "bg-blue-500/10 text-blue-400 border border-blue-500/15"
                            : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        10 Seconds
                      </button>
                    </div>
                  </div>

                  {/* Aspect Ratio Selector */}
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-semibold text-zinc-300">Aspect Ratio</span>
                    <div className="grid grid-cols-3 bg-slate-950/70 border border-white/5 p-1 rounded-xl gap-1 font-mono">
                      {["16:9", "9:16", "1:1"].map((ratio) => (
                        <button
                          key={ratio}
                          onClick={() => setImageRatio(ratio)}
                          className={`py-1.5 text-xs font-medium rounded-lg transition-all ${
                            imageRatio === ratio
                              ? "bg-blue-500/10 text-blue-400 border border-blue-500/15"
                              : "text-zinc-400 hover:text-zinc-200"
                          }`}
                        >
                          {ratio}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Quality Selector */}
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-semibold text-zinc-300">Quality Mode</span>
                    <div className="grid grid-cols-2 bg-slate-950/70 border border-white/5 p-1 rounded-xl gap-1">
                      <button
                        onClick={() => setImageQuality("standard")}
                        className={`py-1.5 text-xs font-medium rounded-lg transition-all ${
                          imageQuality === "standard"
                            ? "bg-blue-500/10 text-blue-400 border border-blue-500/15"
                            : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        Standard
                      </button>
                      <button
                        onClick={() => setImageQuality("pro")}
                        className={`py-1.5 text-xs font-medium rounded-lg transition-all ${
                          imageQuality === "pro"
                            ? "bg-blue-500/10 text-blue-400 border border-blue-500/15"
                            : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        Pro Mode
                      </button>
                    </div>
                  </div>
                </div>

                {/* Generation Actions Wrapper */}
                <div className="mt-4 flex flex-col gap-4">
                  <button
                    onClick={generateImageToVideo}
                    disabled={imageStatus === "uploading" || imageStatus === "generating" || imageStatus === "polling"}
                    className="w-full btn-primary font-bold p-3.5 rounded-xl text-center md:text-base flex items-center justify-center gap-2 disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
                  >
                    {imageStatus === "uploading" || imageStatus === "generating" || imageStatus === "polling" ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>
                          {imageStatus === "uploading" ? "Hosting base64 image on proxy..." : "Generating video with Kling..."}
                        </span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-current text-white" />
                        <span>Animate image with Kling AI</span>
                      </>
                    )}
                  </button>

                  {/* Progress Display */}
                  {(imageStatus === "generating" || imageStatus === "polling" || imageStatus === "uploading") && (
                    <div className="bg-slate-950/50 border border-white/5 rounded-xl p-6 flex flex-col items-center justify-center gap-3">
                      <Loader2 className="w-9 h-9 text-blue-400 animate-spin" />
                      <div className="text-center">
                        <span className="text-sm font-semibold block text-slate-200 animate-pulse">
                          {imageStatus === "uploading" ? "Hosting user photo resource..." : "Polling animation progress..."}
                        </span>
                        <span className="text-xs text-zinc-500 block mt-1 font-mono">
                          {imageTaskId ? `Task ID: ${imageTaskId}` : "Connecting proxy server"}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Error Indicator */}
                  {imageError && (
                    <div className="bg-rose-500/5 border border-rose-500/15 text-rose-400 rounded-xl p-4 flex items-start gap-3">
                      <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5 text-rose-500" />
                      <div>
                        <span className="text-sm font-semibold block">Generation Error</span>
                        <p className="text-xs text-rose-400/90 mt-1">{imageError}</p>
                      </div>
                    </div>
                  )}

                  {/* Result Panel */}
                  {imageResultVideo && (
                    <div className="bg-slate-950/60 border border-white/5 rounded-xl p-4 flex flex-col gap-3">
                      <span className="text-xs text-zinc-400 block font-mono">Completed Output:</span>
                      <video src={imageResultVideo} controls className="w-full h-auto max-h-[360px] rounded-lg border border-white/5 bg-black" />
                      <a 
                        href={imageResultVideo}
                        download="kling-image-video.mp4"
                        className="bg-white/5 hover:bg-white/10 text-white font-semibold text-center p-2.5 rounded-lg text-xs flex items-center justify-center gap-1.5 transition-colors border border-white/5"
                      >
                        <Download className="w-4 h-4" /> Download Video
                      </a>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {/* VIEW 3: FRAME-TO-FRAME */}
            {activeTab === "frame2frame" && (
              <motion.div
                key="frame2frame"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex flex-col gap-6"
              >
                <div>
                  <h2 className="text-lg font-semibold text-zinc-100 flex items-center gap-2">
                    <Layers className="w-5 h-5 text-blue-400" /> Frame to Frame Transition
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1">
                    Upload two keyframes. Kling AI constructs a realistic fluid animation bridging them.
                  </p>
                </div>

                {/* Upload Fields (Start and End Image) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Start Frame */}
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-semibold text-zinc-300">Start Frame (Keyframe A)</span>
                    
                    {!startImageFile ? (
                      <div className="border border-dashed border-white/10 hover:border-blue-500/50 bg-slate-950/50 hover:bg-slate-950/80 rounded-xl p-6 flex flex-col items-center justify-center gap-2 cursor-pointer relative group transition-all h-[150px]">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleLogoUpload(e, setStartImageFile)}
                          className="absolute inset-0 opacity-0 cursor-pointer"
                        />
                        <div className="bg-white/5 border border-white/10 p-2 rounded-full text-zinc-400 group-hover:text-blue-400 transition-colors">
                          <Upload className="w-4 h-4" />
                        </div>
                        <span className="text-[10px] font-semibold text-zinc-200">Upload Start image</span>
                      </div>
                    ) : (
                      <div className="bg-slate-950/60 border border-white/5 rounded-xl p-3 flex flex-row items-center justify-between gap-3 h-[150px]">
                        <div className="flex items-center gap-3">
                          <img 
                            src={startImageFile} 
                            alt="Start frame preview" 
                            className="w-20 h-20 object-cover rounded-lg border border-white/10 bg-slate-900"
                          />
                          <div>
                            <span className="text-[11px] font-semibold text-zinc-200 block">Staged Start</span>
                            <span className="text-[9px] text-blue-400 block font-mono">Frame A Connected</span>
                          </div>
                        </div>
                        <button
                          onClick={() => setStartImageFile(null)}
                          className="p-1.5 hover:text-rose-400 text-zinc-500 transition-colors cursor-pointer"
                          disabled={frameStatus === "uploading" || frameStatus === "generating" || frameStatus === "polling"}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* End Frame */}
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-semibold text-zinc-300">End Frame (Keyframe B)</span>
                    
                    {!endImageFile ? (
                      <div className="border border-dashed border-white/10 hover:border-blue-500/50 bg-slate-950/50 hover:bg-slate-950/80 rounded-xl p-6 flex flex-col items-center justify-center gap-2 cursor-pointer relative group transition-all h-[150px]">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleLogoUpload(e, setEndImageFile)}
                          className="absolute inset-0 opacity-0 cursor-pointer"
                        />
                        <div className="bg-white/5 border border-white/10 p-2 rounded-full text-zinc-400 group-hover:text-blue-400 transition-colors">
                          <Upload className="w-4 h-4" />
                        </div>
                        <span className="text-[10px] font-semibold text-zinc-200">Upload End image</span>
                      </div>
                    ) : (
                      <div className="bg-slate-950/60 border border-white/5 rounded-xl p-3 flex flex-row items-center justify-between gap-3 h-[150px]">
                        <div className="flex items-center gap-3">
                          <img 
                            src={endImageFile} 
                            alt="End frame preview" 
                            className="w-20 h-20 object-cover rounded-lg border border-white/10 bg-slate-900"
                          />
                          <div>
                            <span className="text-[11px] font-semibold text-zinc-200 block">Staged End</span>
                            <span className="text-[9px] text-blue-400 block font-mono">Frame B Connected</span>
                          </div>
                        </div>
                        <button
                          onClick={() => setEndImageFile(null)}
                          className="p-1.5 hover:text-rose-400 text-zinc-500 transition-colors cursor-pointer"
                          disabled={frameStatus === "uploading" || frameStatus === "generating" || frameStatus === "polling"}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Transition description prompt */}
                <div className="flex flex-col gap-2">
                  <label htmlFor="frame-prompt-ta" className="text-xs font-semibold text-zinc-300">Transform Prompt (Optional)</label>
                  <textarea
                    id="frame-prompt-ta"
                    value={framePrompt}
                    onChange={(e) => setFramePrompt(e.target.value)}
                    placeholder="Describe the action morphing the two frames together (e.g. apple gets bitten into, person smiles, candle melts)..."
                    className="w-full elegant-input rounded-xl p-3.5 text-sm placeholder-zinc-500 min-h-[85px] resize-none"
                    disabled={frameStatus === "generating" || frameStatus === "polling" || frameStatus === "uploading"}
                  />
                </div>

                {/* Configurations */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Duration */}
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-semibold text-zinc-300">Duration</span>
                    <div className="grid grid-cols-2 bg-slate-950/70 border border-white/5 p-1 rounded-xl gap-1">
                      <button
                        onClick={() => setFrameDuration(5)}
                        className={`py-1.5 text-xs font-medium rounded-lg transition-all ${
                          frameDuration === 5
                            ? "bg-blue-500/10 text-blue-400 border border-blue-500/15"
                            : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        5 Seconds
                      </button>
                      <button
                        onClick={() => setFrameDuration(10)}
                        className={`py-1.5 text-xs font-medium rounded-lg transition-all ${
                          frameDuration === 10
                            ? "bg-blue-500/10 text-blue-400 border border-blue-500/15"
                            : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        10 Seconds
                      </button>
                    </div>
                  </div>

                  {/* Aspect Ratio */}
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-semibold text-zinc-300">Aspect Ratio</span>
                    <div className="grid grid-cols-3 bg-slate-950/70 border border-white/5 p-1 rounded-xl gap-1 font-mono">
                      {["16:9", "9:16", "1:1"].map((ratio) => (
                        <button
                          key={ratio}
                          onClick={() => setFrameRatio(ratio)}
                          className={`py-1.5 text-xs font-medium rounded-lg transition-all ${
                            frameRatio === ratio
                              ? "bg-blue-500/10 text-blue-400 border border-blue-500/15"
                              : "text-zinc-400 hover:text-zinc-200"
                          }`}
                        >
                          {ratio}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Quality Mode */}
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-semibold text-zinc-300">Quality Mode</span>
                    <div className="grid grid-cols-2 bg-slate-950/70 border border-white/5 p-1 rounded-xl gap-1">
                      <button
                        onClick={() => setFrameQuality("standard")}
                        className={`py-1.5 text-xs font-medium rounded-lg transition-all ${
                          frameQuality === "standard"
                            ? "bg-blue-500/10 text-blue-400 border border-blue-500/15"
                            : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        Standard
                      </button>
                      <button
                        onClick={() => setFrameQuality("pro")}
                        className={`py-1.5 text-xs font-medium rounded-lg transition-all ${
                          frameQuality === "pro"
                            ? "bg-blue-500/10 text-blue-400 border border-blue-500/15"
                            : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        Pro Mode
                      </button>
                    </div>
                  </div>
                </div>

                {/* Submitting transitions wrapper */}
                <div className="mt-4 flex flex-col gap-4">
                  <button
                    onClick={generateFrameToFrame}
                    disabled={frameStatus === "uploading" || frameStatus === "generating" || frameStatus === "polling"}
                    className="w-full btn-primary font-bold p-3.5 rounded-xl text-center md:text-base flex items-center justify-center gap-2 disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
                  >
                    {frameStatus === "uploading" || frameStatus === "generating" || frameStatus === "polling" ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>
                          {frameStatus === "uploading" ? "Hosting static images (Frames A + B)..." : "Interpolating frames..."}
                        </span>
                      </>
                    ) : (
                      <>
                        <Layers className="w-4 h-4 text-white" />
                        <span>Morph Frames with Kling AI</span>
                      </>
                    )}
                  </button>

                  {/* Status Box */}
                  {(frameStatus === "generating" || frameStatus === "polling" || frameStatus === "uploading") && (
                    <div className="bg-slate-950/50 border border-white/5 rounded-xl p-6 flex flex-col items-center justify-center gap-3">
                      <Loader2 className="w-9 h-9 text-blue-400 animate-spin" />
                      <div className="text-center w-full">
                        <span className="text-sm font-semibold block text-slate-200 animate-pulse">
                          {frameStatus === "uploading" ? "Hosting static images (Frames A + B)..." : "Kling AI is animating between keyframes..."}
                        </span>
                        <span className="text-xs text-zinc-500 block mt-1 font-mono">
                          {frameTaskId ? `Task ID: ${frameTaskId}` : "Registering Frame Task"}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Error display */}
                  {frameError && (
                    <div className="bg-rose-500/5 border border-rose-500/15 text-rose-400 rounded-xl p-4 flex items-start gap-3">
                      <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5 text-rose-500" />
                      <div>
                        <span className="text-sm font-semibold block">Transition Failure</span>
                        <p className="text-xs text-rose-400/90 mt-1">{frameError}</p>
                      </div>
                    </div>
                  )}

                  {/* Succeeded Transition Clip */}
                  {frameResultVideo && (
                    <div className="bg-slate-950/60 border border-white/5 rounded-xl p-4 flex flex-col gap-3">
                      <span className="text-xs text-zinc-400 block font-mono">Completed Output:</span>
                      <video src={frameResultVideo} controls className="w-full h-auto max-h-[360px] rounded-lg border border-white/5 bg-black" />
                      <a 
                        href={frameResultVideo}
                        download="kling-transition.mp4"
                        className="bg-white/5 hover:bg-white/10 text-white font-semibold text-center p-2.5 rounded-lg text-xs flex items-center justify-center gap-1.5 transition-colors border border-white/5"
                      >
                        <Download className="w-4 h-4" /> Download Transition
                      </a>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {/* VIEW 4: SETTINGS */}
            {activeTab === "settings" && (
              <motion.div
                key="settings"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex flex-col gap-6"
              >
                <div>
                  <h2 className="text-lg font-semibold text-zinc-100 flex items-center gap-2">
                    <Settings className="w-5 h-5 text-blue-400" /> API Connections Config
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1">
                    Store connection tokens to run video creation. These keys reside locally on your device in Secure Storage.
                  </p>
                </div>

                <form onSubmit={handleSaveSettings} className="flex flex-col gap-5">
                  
                  {/* Access Key */}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between items-center">
                      <label htmlFor="kling-access-key-input" className="text-xs font-semibold text-zinc-300">Kling Access Key</label>
                      <a 
                        href="https://api.klingai.com/"
                        target="_blank" 
                        rel="noreferrer"
                        className="text-[10px] text-blue-400 hover:underline flex items-center gap-1"
                      >
                        Get Kling Access <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    </div>
                    <input
                      id="kling-access-key-input"
                      type="text"
                      placeholder="Input Kling API Access Key"
                      value={settings.klingAccessKey}
                      onChange={(e) => setSettings({ ...settings, klingAccessKey: e.target.value })}
                      className="w-full elegant-input rounded-xl p-3 text-sm font-mono"
                    />
                  </div>

                  {/* Secret Key with Hide/Show */}
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="kling-secret-key-input" className="text-xs font-semibold text-zinc-300">Kling Confidential Secret Key</label>
                    <div className="relative">
                      <input
                        id="kling-secret-key-input"
                        type={showSecretKey ? "text" : "password"}
                        placeholder="Input Kling API Secret Credentials"
                        value={settings.klingSecretKey}
                        onChange={(e) => setSettings({ ...settings, klingSecretKey: e.target.value })}
                        className="w-full elegant-input rounded-xl p-3 pr-10 text-sm font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSecretKey(!showSecretKey)}
                        className="absolute right-3 top-3 text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
                      >
                        {showSecretKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Fal.ai API Key with Hide/Show */}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between items-center">
                      <label htmlFor="fal-api-key-input" className="text-xs font-semibold text-zinc-300">Fal.ai API Key (Stored)</label>
                      <a 
                        href="https://fal.ai/"
                        target="_blank" 
                        rel="noreferrer"
                        className="text-[10px] text-blue-400 hover:underline flex items-center gap-1"
                      >
                        Get Fal.ai Key <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    </div>
                    <div className="relative">
                      <input
                        id="fal-api-key-input"
                        type={showFalKey ? "text" : "password"}
                        placeholder="Input Fal.ai API Token (Optional config)"
                        value={settings.falAiApiKey}
                        onChange={(e) => setSettings({ ...settings, falAiApiKey: e.target.value })}
                        className="w-full elegant-input rounded-xl p-3 pr-10 text-sm font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setShowFalKey(!showFalKey)}
                        className="absolute right-3 top-3 text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
                      >
                        {showFalKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Setting buttons */}
                  <div className="flex items-center gap-3 mt-2">
                    <button
                      type="submit"
                      className="flex-1 btn-primary font-bold p-3 rounded-xl text-center text-sm shadow-md cursor-pointer"
                    >
                      Save Configuration
                    </button>
                    
                    <button
                      type="button"
                      onClick={clearCredentials}
                      className="bg-white/5 hover:bg-white/10 text-zinc-300 border border-white/5 px-4 py-3 rounded-xl text-xs font-semibold text-center transition-colors cursor-pointer"
                    >
                      Reset Keys
                    </button>
                  </div>
                </form>

                {/* Confirm banner */}
                <AnimatePresence>
                  {settingsSavedMsg && (
                    <motion.div
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="bg-emerald-500/10 border border-emerald-500/15 text-emerald-400 p-3 rounded-xl flex items-center gap-2 text-xs font-medium"
                    >
                      <CheckCircle className="w-4 h-4 text-emerald-400" /> Credentials Saved Locally! You can start generating videos now.
                    </motion.div>
                  )}
                </AnimatePresence>

              </motion.div>
            )}

          </AnimatePresence>
        </div>

        {/* WORK HISTORY MODULE (Collapsible, visually pristine) */}
        {taskHistory.length > 0 && (
          <div className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col gap-4 shadow-xl">
            
            {/* Title banner */}
            <div className="flex items-center justify-between border-b border-white/5 pb-3">
              <span className="text-sm font-semibold text-zinc-200 flex items-center gap-2 font-mono">
                <History className="w-4 h-4 text-blue-400 animate-pulse" /> TASK PIPELINE HISTORY ({taskHistory.length})
              </span>
              <button
                onClick={() => {
                  if (confirm("Are you sure you want to clear your local task logs?")) {
                    updateHistory([]);
                  }
                }}
                className="text-[10px] text-zinc-400 hover:text-rose-400 font-semibold cursor-pointer"
              >
                Clear Logs
              </button>
            </div>

            {/* List */}
            <div className="flex flex-col gap-3 max-h-[350px] overflow-y-auto pr-1">
              {taskHistory.map((task) => (
                <div 
                  key={task.taskId} 
                  className="bg-slate-950/40 border border-white/5 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:border-white/10 transition-colors"
                >
                  {/* Meta items */}
                  <div className="flex-1 flex flex-col gap-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-semibold tracking-wide uppercase ${
                        task.type === "text2video" ? "bg-blue-500/10 text-blue-400 border border-blue-500/15" :
                        task.type === "image2video" ? "bg-indigo-500/10 text-indigo-400 border border-indigo-500/15" : "bg-purple-500/10 text-purple-400 border border-purple-500/15"
                      }`}>
                        {task.type === "text2video" ? "Text to Video" :
                         task.type === "image2video" ? "Image to Video" : "Frame to Frame"}
                      </span>
                      
                      <span className="text-[10px] text-zinc-500 font-mono">
                        {new Date(task.createdAt).toLocaleTimeString()}
                      </span>
                      
                      <span className="text-[10px] text-zinc-500 font-mono">
                        ID: {task.taskId.substring(0, 8)}...
                      </span>
                    </div>

                    <p className="text-zinc-250 text-xs font-medium truncate" title={task.prompt}>
                      Prompt: {task.prompt}
                    </p>

                    <div className="flex items-center gap-3 text-[10px] text-zinc-500 font-mono">
                      <span>Duration: {task.duration}s</span>
                      <span>Ratio: {task.aspectRatio}</span>
                    </div>
                  </div>

                  {/* Actions / Status checks */}
                  <div className="flex items-center gap-2 justify-end">
                    
                    {/* Failed task */}
                    {task.status === "failed" && (
                      <div className="text-right">
                        <span className="text-xs text-rose-400 font-medium block">Failed</span>
                        {task.errorMessage && (
                          <span className="text-[10px] text-zinc-500 block max-w-xs truncate" title={task.errorMessage}>
                            {task.errorMessage}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Rendering progress / Polling status */}
                    {(task.status === "submitted" || task.status === "processing") && (
                      <div className="flex items-center gap-1.5 px-2.5 py-1 bg-amber-500/5 border border-amber-500/15 text-amber-400 rounded-lg text-[10px] font-medium font-mono">
                        <Loader2 className="w-3 h-3 animate-spin text-amber-500" />
                        <span>Rendering...</span>
                      </div>
                    )}

                    {/* Succeeded video trigger */}
                    {task.status === "succeeded" && task.videoUrl && (
                      <div className="flex gap-1.5 w-full sm:w-auto">
                        <button
                          onClick={() => {
                            // Stage this video URL for active preview screen
                            if (task.type === "text2video") {
                              setActiveTab("text2video");
                              setTextResultVideo(task.videoUrl || null);
                              setTextTaskId(task.taskId);
                              setTextStatus("succeeded");
                              setTextPrompt(task.prompt);
                            } else if (task.type === "image2video") {
                              setActiveTab("image2video");
                              setImageResultVideo(task.videoUrl || null);
                              setImageTaskId(task.taskId);
                              setImageStatus("succeeded");
                            } else {
                              setActiveTab("frame2frame");
                              setFrameResultVideo(task.videoUrl || null);
                              setFrameTaskId(task.taskId);
                              setFrameStatus("succeeded");
                            }
                          }}
                          className="bg-white/5 border border-white/5 hover:bg-white/10 text-zinc-200 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                        >
                          <Play className="w-3 h-3 fill-current text-blue-400" /> Watch Output
                        </button>
                        
                        <a 
                          href={task.videoUrl}
                          download={`kling-${task.taskId}.mp4`}
                          target="_blank"
                          rel="noreferrer"
                          className="bg-white/5 border border-white/5 hover:bg-white/10 text-white p-1.5 rounded-lg text-xs transition-colors block cursor-pointer"
                          title="Download video raw file"
                        >
                          <Download className="w-3.5 h-3.5 text-zinc-300" />
                        </a>
                      </div>
                    )}

                    {/* Delete item */}
                    <button
                      onClick={() => deleteTask(task.taskId)}
                      className="text-zinc-600 hover:text-rose-400 p-1 rounded transition-colors cursor-pointer"
                      title="Delete from history"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

          </div>
        )}

      </main>

      {/* Humble Elegant Footer */}
      <footer className="border-t border-white/5 bg-[#05080e] py-6 mt-12 text-center text-xs text-zinc-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p>
            Kling AI Workstation &copy; 2026. All operations processed server-side.
          </p>
          <div className="flex items-center gap-4">
            <a href="https://api.klingai.com" target="_blank" rel="noreferrer" className="hover:text-blue-400 transition-colors">
              Official Kling AI Website
            </a>
            <span className="text-zinc-800">|</span>
            <a href="https://fal.ai" target="_blank" rel="noreferrer" className="hover:text-blue-400 transition-colors">
              Fal.ai Powered Engine
            </a>
          </div>
        </div>
      </footer>
      
    </div>
  );
}
