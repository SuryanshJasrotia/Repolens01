import { GoogleGenAI } from "@google/genai";

export const gemini = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY as string,
});

export const EMBEDDING_MODEL = "text-embedding-004";
export const TEXT_MODEL = "gemini-2.5-pro"; // Or standard depending on cost vs performance

export async function generateEmbeddings(texts: string[]) {
  try {
    const response = await gemini.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: texts,
    });
    
    // Google's API typically returns an array of embeddings
    return response.embeddings?.map(e => e.values) || [];
  } catch (error) {
    console.error("Gemini embedding error:", error);
    throw new Error("Failed to generate embeddings via Gemini");
  }
}

export async function generateReview(prompt: string) {
  try {
    const response = await gemini.models.generateContent({
      model: TEXT_MODEL,
      contents: prompt,
      config: {
        temperature: 0.2, // Low temp for more deterministic code review
        responseMimeType: "application/json",
      }
    });
    
    return response.text;
  } catch (error) {
    console.error("Gemini review generation error:", error);
    throw new Error("Failed to generate review via Gemini");
  }
}
