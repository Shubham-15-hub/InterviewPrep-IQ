
import { NextRequest } from "next/server";
import Groq from "groq-sdk";
import { buildInterviewerSystemPrompt } from "@/lib/prompts";
import { JobDetails, TranscriptMessage } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

function getGroqClient() {
  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey) {
    throw new Error("GROQ_API_KEY is missing.");
  }

  return new Groq({ apiKey });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const { resumeText, jobDetails, transcript } = body as {
      resumeText?: string;
      jobDetails?: JobDetails;
      transcript?: TranscriptMessage[];
    };

    if (!resumeText || !jobDetails?.jobRole || !jobDetails?.company) {
      return new Response("Missing resume text or job details.", {
        status: 400,
      });
    }

    const history = transcript ?? [];

    const groq = getGroqClient();

    const messages: Groq.Chat.ChatCompletionMessageParam[] = [
      {
        role: "system",
        content: buildInterviewerSystemPrompt(resumeText, jobDetails),
      },
      ...history.map((message) => ({
        role: message.role === "interviewer" ? "assistant" as const : "user" as const,
        content: message.text,
      })),
    ];

    // Start the interview when no previous messages exist.
    if (history.length === 0) {
      messages.push({
        role: "user",
        content: "Please begin the interview with your first question.",
      });
    }

    const stream = await groq.chat.completions.create({
      model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
      messages,
      temperature: 0.7,
      max_completion_tokens: 1024,
      stream: true,
    });

    const encoder = new TextEncoder();

    const readable = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          for await (const chunk of stream) {
            const content = chunk.choices[0]?.delta?.content;

            if (typeof content === "string" && content.length > 0) {
              controller.enqueue(encoder.encode(content));
            }
          }
        } catch (error) {
          console.error("Interview stream error:", error);

          controller.error(error);
          return;
        }

        controller.close();
      },
    });

    return new Response(readable, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Interview generation error:", error);

    return new Response("Failed to generate interview response.", {
      status: 500,
    });
  }
}
