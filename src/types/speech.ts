export interface BuddyRecognitionResult {
  readonly isFinal: boolean;
  readonly 0: { readonly transcript: string };
}

export interface BuddyRecognitionResults {
  readonly length: number;
  readonly [index: number]: BuddyRecognitionResult;
}

export interface BuddyRecognitionEvent {
  readonly resultIndex: number;
  readonly results: BuddyRecognitionResults;
}

export interface BuddyRecognitionErrorEvent {
  readonly error: string;
}

export interface BuddySpeechRecognition extends EventTarget {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: BuddyRecognitionEvent) => void) | null;
  onerror: ((event: BuddyRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

declare global {
  interface Window {
    SpeechRecognition?: new () => BuddySpeechRecognition;
    webkitSpeechRecognition?: new () => BuddySpeechRecognition;
  }
}
