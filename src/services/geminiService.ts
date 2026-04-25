import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: (process.env as any).GEMINI_API_KEY });
const MODEL = "gemini-3-flash-preview";

export interface NewWord {
  mm: string;
  en: string;
}

export interface ConversionResponse {
  text: string;
  new: NewWord[];
}

export async function convertToMyanglish(inputText: string, existingWords: string[]): Promise<ConversionResponse> {
  const prompt = `You are a background AI inside a Myanmar text processing app.

Task:
- Automatically convert Myanmar (Unicode) text into natural Myanglish.

Strict Rules:
1. Output ONLY the result text (no labels, no explanation).
2. Do not add phrases like "Convert to Myanglish".
3. Keep output clean and minimal.
4. Preserve original spacing and sentence structure.
5. Do not expand or make the sentence longer.
6. Remove unnecessary filler words if they do not affect meaning.
7. Use common, natural Myanglish spelling.

Identify unique words not in the local map.
Known words: [${existingWords.join(", ")}]

Output Format (STRICT JSON):
{
  "text": "...",
  "new": [
    {"mm": "...", "en": "..."}
  ]
}

Input: "${inputText}"`;

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: [{ text: prompt }],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          text: { type: Type.STRING },
          new: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                mm: { type: Type.STRING },
                en: { type: Type.STRING }
              },
              required: ["mm", "en"]
            }
          }
        },
        required: ["text", "new"]
      }
    }
  });

  try {
    return JSON.parse(response.text || "{}");
  } catch (e) {
    console.error("JSON Parsing Error:", e);
    return {
      text: response.text || "",
      new: []
    };
  }
}

export async function getPronunciationGuide(word: string): Promise<string> {
  const prompt = `Provide a very brief phonetic pronunciation guide for the Myanglish word: "${word}".
Use simple English sounds (e.g., "kyei-zu-tin-bar-te").
Return ONLY the guide string. No extra text.`;

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: [{ text: prompt }],
  });

  return response.text || word;
}
