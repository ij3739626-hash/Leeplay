
import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });

export const analyzeMusicQuery = async (query: string) => {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `PERFORMANCE MODE: ULTRA-FAST ARCHIVE MATCHING.
      QUERY: "${query}"
      
      CORE RULES:
      1. CRITICAL: Find only the TOP 5 most accurate YouTube matches.