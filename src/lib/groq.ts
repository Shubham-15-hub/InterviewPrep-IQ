
import Groq from "groq-sdk";
import { z } from "zod";

function getGroqClient() {
  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey) {
    throw new Error(
      "GROQ_API_KEY is missing. Add it to your .env.local file."
    );
  }

  return new Groq({ apiKey });
}

export async function generateStructured<T extends z.ZodType>(params: {
  systemInstruction: string;
  input: string;
  schema: T;
}): Promise<z.infer<T>> {
  const groq = getGroqClient();

  const model =
    process.env.GROQ_MODEL || "openai/gpt-oss-120b";

  // Convert the Zod schema into JSON Schema.
  const jsonSchema = JSON.stringify(
    z.toJSONSchema(params.schema),
    null,
    2
  );

  const systemPrompt = `
${params.systemInstruction}

STRICT JSON OUTPUT REQUIREMENTS:

1. Return exactly one valid JSON object.
2. Do not return Markdown or code fences.
3. Do not include explanations outside the JSON.
4. Include EVERY required property.
5. Use the correct data types for every property.
6. Do not rename any properties.
7. Do not omit properties or return null unless explicitly allowed.
8. Follow this JSON Schema exactly:

${jsonSchema}
`;

  let lastError = "Unknown generation error.";

  // Try generation twice to recover from invalid model responses.
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await groq.chat.completions.create({
        model,
        temperature: 0.2,
        response_format: {
          type: "json_object",
        },
        messages: [
          {
            role: "system",
            content: systemPrompt,
          },
          {
            role: "user",
            content: `
${params.input}

Generate the complete response following the exact JSON Schema provided in the system instructions.
Every required field must be present.
`,
          },
          ...(attempt === 2
            ? [
                {
                  role: "assistant" as const,
                  content: "The previous response did not satisfy the required schema.",
                },
                {
                  role: "user" as const,
                  content: `
Generate the response again.

IMPORTANT:
The previous response was invalid.
Correct all missing fields, incorrect data types, and structural errors.
Return a complete JSON object matching the schema exactly.
`,
                },
              ]
            : []),
        ],
      });

      const output = response.choices[0]?.message?.content;

      if (!output) {
        throw new Error("Groq returned an empty response.");
      }

      let parsed: unknown;

      try {
        parsed = JSON.parse(output);
      } catch {
        throw new Error("Groq returned invalid JSON.");
      }

      const validation = params.schema.safeParse(parsed);

      if (validation.success) {
        return validation.data;
      }

      lastError = JSON.stringify(
        validation.error.issues,
        null,
        2
      );

      console.error(
        `Groq schema validation failed (attempt ${attempt}):`,
        lastError
      );
    } catch (error) {
      lastError =
        error instanceof Error ? error.message : String(error);

      console.error(
        `Groq generation failed (attempt ${attempt}):`,
        lastError
      );

      if (attempt === 2) {
        throw new Error(
          `Groq generation failed after 2 attempts: ${lastError}`
        );
      }
    }
  }

  throw new Error(
    `Groq could not generate a valid response matching the required schema: ${lastError}`
  );
}
