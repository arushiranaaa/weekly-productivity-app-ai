/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

export async function parseBrainDump(text: string) {
  const prompt = `
    You are the FlowState AI Assistant. Extract tasks from this brain dump.
    For each task, determine:
    1. Title (short and active)
    2. Description (optional context)
    3. Energy Level (Low, Medium, High) based on intensity
    4. Duration (minutes)
    5. Vibe (one word describing the feeling, e.g., "Grind", "Chill", "Creative")
    
    Respond STRICTLY in JSON format.
    Input: "${text}"
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          tasks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                energyLevel: { type: Type.STRING, enum: ["Low", "Medium", "High"] },
                durationMinutes: { type: Type.NUMBER },
                vibe: { type: Type.STRING }
              }
            }
          }
        }
      }
    }
  });

  try {
    const jsonStr = response.text || '{ "tasks": [] }';
    return JSON.parse(jsonStr);
  } catch (e) {
    console.error("Failed to parse Gemini response", e);
    return { tasks: [] };
  }
}

export async function generateMicroBites(taskTitle: string, taskDescription: string) {
  const prompt = `
    As an AI Body Doubling partner, break the task "${taskTitle}" (${taskDescription}) into 3-5 "micro-bites".
    Each bite must be something that takes less than 5 minutes to start or finish.
    Make it empathetic and encouraging.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          bites: { type: Type.ARRAY, items: { type: Type.STRING } },
          encouragement: { type: Type.STRING }
        }
      }
    }
  });

  try {
    const jsonStr = response.text || '{ "bites": [], "encouragement": "" }';
    return JSON.parse(jsonStr);
  } catch (e) {
    return { bites: ["Just open the file", "Write one sentence"], encouragement: "You've got this!" };
  }
}

export async function generateAutoDraft(taskTitle: string) {
  const prompt = `
    Pre-generate the first 3 lines or a basic outline for: "${taskTitle}".
    This is to stop "blank page" paralysis. Keep it short.
    Just return the text content.
  `;
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt
  });
  return response.text?.trim() || "";
}

export async function generateWeeklyNarrative(tasks: any[]) {
  const taskSummary = tasks.map(t => `${t.title} (${t.status})`).join(", ");
  const prompt = `
    Write a 3-paragraph "story" of the week's wins and patterns based on these tasks: ${taskSummary}.
    Focus on the "vibe" and progress. Be empathetic and supportive.
    Avoid standard corporate tone. Use a "Gen Z/Millennial" friendly, supportive tone.
  `;
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt
  });
  return response.text?.trim() || "";
}
