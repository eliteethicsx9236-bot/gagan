export type TabType = "text2video" | "image2video" | "frame2frame" | "settings";

export interface SettingsType {
  klingAccessKey: string;
  klingSecretKey: string;
  falAiApiKey: string;
}

export type GenerationStatus = "idle" | "uploading" | "generating" | "polling" | "succeeded" | "failed";

export interface VideoTaskResult {
  taskId: string;
  type: "text2video" | "image2video" | "frame2frame";
  prompt: string;
  status: "submitted" | "processing" | "succeeded" | "failed" | "unknown";
  videoUrl?: string;
  errorMessage?: string;
  duration: number; // 5 or 10
  aspectRatio: string; // "16:9", "9:16", "1:1"
  createdAt: number;
}
