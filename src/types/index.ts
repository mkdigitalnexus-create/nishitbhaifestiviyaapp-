export type Category = "black" | "white" | "politics" | "gujarati";

export interface ClientFrame {
  id: string;
  globalId: string;
  separateId: string;
  category: Category;
  companyName: string;
  personName: string;
  whatsappNo: string;
  startDate: string;
  endDate: string;
  postFrameUrl: string;
  reelFrameUrl?: string;
  assetCount?: number;
  createdAt: string;
}

export type BatchMediaType = "post" | "reel";

export interface ClientAsset {
  id: string;
  clientId: string;
  jobId: string;
  mediaType: BatchMediaType;
  category: Category;
  batchDate: string;
  sourceFilename: string;
  outputFilename: string;
  assetUrl: string;
  width: number;
  height: number;
  fileSize: number;
  createdAt: string;
}

export type StoryOption =
  | "All"
  | "Last 7 Days"
  | "Questions"
  | "BirthDay"
  | "Poll";

export interface StoryItem {
  id: string;
  option: StoryOption;
  mediaUrl: string;
  storyText: string;
  createdAt: string;
}
