export type Mode = "live" | "static";

export interface Level {
  id: string;
  world: number;
  stage: number;
  name: string;
  world_name: string;
}

/** What the agent did on one step (shared by live messages and static recordings). */
export interface StepData {
  t: number;
  action_name: string;
  probs: number[];
  value: number;
  coins: number;
  x: number;
  progress: number;
  flag_get: boolean;
}

export interface LiveStep extends StepData {
  type: "step";
  action: number;
  frames: string[];
}

export type EndReason = "flag" | "dead" | "stalled" | "time" | "stopped";

export interface LiveEnd {
  type: "end";
  flag_get: boolean;
  steps: number;
  reason: EndReason;
}

export interface Recording {
  fps: number;
  steps: StepData[];
}
