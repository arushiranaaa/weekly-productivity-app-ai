/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type EnergyLevel = 'Low' | 'Medium' | 'High';

export interface UserProfile {
  uid: string;
  displayName: string | null;
  email: string | null;
  currentEnergy: EnergyLevel;
  onboardingComplete: boolean;
}

export type TaskStatus = 'todo' | 'done';

export interface Task {
  id: string;
  userId: string;
  title: string;
  description: string;
  energyLevel: EnergyLevel;
  status: TaskStatus;
  scheduledAt: string | null;
  durationMinutes: number;
  autoDraft: string | null;
  createdAt: string;
  vibe: string | null;
}

export interface WeeklyNarrative {
  id: string;
  userId: string;
  weekStartDate: string;
  content: string;
  createdAt: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}
