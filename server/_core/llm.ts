import { ENV } from "./env";
import { outboundSignal, OUTBOUND_LONG_TIMEOUT_MS } from "./outbound";
import { isStandalonePlatform } from "./platform";

export type Role = "system" | "user" | "assistant" | "tool" | "function";

export type TextContent = {
  type: "text";
  text: string;
};

export type ImageContent = {
  type: "image_url";
  image_url: {
    url: string;
    detail?: "auto" | "low" | "high";
  };
};

export type FileContent = {
  type: "file_url";
  file_url: {
    url: string;
    mime_type?: "audio/mpeg" | "audio/wav" | "application/pdf" | "audio/mp4" | "video/mp4" ;
  };
};

export type MessageContent = string | TextContent | ImageContent | FileContent;

export type Message = {
  role: Role;
  content: MessageContent | MessageContent[];
  name?: string;
  tool_call_id?: string;
};

export type Tool = {
  type: "function";
  function: {
    name: string;
    description?: string;
    parameters?: Record<string, unknown>;
  };
};

export type ToolChoicePrimitive = "none" | "auto" | "required";
export type ToolChoiceByName = { name: string };
export type ToolChoiceExplicit = {
  type: "function";
  function: {
    name: string;
  };
};

export type ToolChoice =
  | ToolChoicePrimitive
  | ToolChoiceByName
  | ToolChoiceExplicit;

export type InvokeParams = {
  messages: Message[];
  tools?: Tool[];
  toolChoice?: ToolChoice;
  tool_choice?: ToolChoice;
  maxTokens?: number;
  max_tokens?: number;
  outputSchema?: OutputSchema;
  output_schema?: OutputSchema;
  responseFormat?: ResponseFormat;
  response_format?: ResponseFormat;
};

export type ToolCall = {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
};

export type InvokeResult = {
  id: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: Role;
      content: string | Array<TextContent | ImageContent | FileContent>;
      tool_calls?: ToolCall[];
    };
    finish_reason: string | null;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
};

export type JsonSchema = {
  name: string;
  schema: Record<string, unknown>;
  strict?: boolean;
};

export type OutputSchema = JsonSchema;

export type ResponseFormat =
  | { type: "text" }
  | { type: "json_object" }
  | { type: "json_schema"; json_schema: JsonSchema };

const ensureArray = (
  value: MessageContent | MessageContent[]
): MessageContent[] => (Array.isArray(value) ? value : [value]);

const normalizeContentPart = (
  part: MessageContent
): TextContent | ImageContent | FileContent => {
  if (typeof part === "string") {
    return { type: "text", text: part };
  }

  if (part.type === "text") {
    return part;
  }

  if (part.type === "image_url") {
    return part;
  }

  if (part.type === "file_url") {
    return part;
  }

  throw new Error("Unsupported message content part");
};

const normalizeMessage = (message: Message) => {
  const { role, name, tool_call_id } = message;

  if (role === "tool" || role === "function") {
    const content = ensureArray(message.content)
      .map(part => (typeof part === "string" ? part : JSON.stringify(part)))
      .join("\n");

    return {
      role,
      name,
      tool_call_id,
      content,
    };
  }

  const contentParts = ensureArray(message.content).map(normalizeContentPart);

  // If there's only text content, collapse to a single string for compatibility
  if (contentParts.length === 1 && contentParts[0].type === "text") {
    return {
      role,
      name,
      content: contentParts[0].text,
    };
  }

  return {
    role,
    name,
    content: contentParts,
  };
};

const normalizeToolChoice = (
  toolChoice: ToolChoice | undefined,
  tools: Tool[] | undefined
): "none" | "auto" | ToolChoiceExplicit | undefined => {
  if (!toolChoice) return undefined;

  if (toolChoice === "none" || toolChoice === "auto") {
    return toolChoice;
  }

  if (toolChoice === "required") {
    if (!tools || tools.length === 0) {
      throw new Error(
        "tool_choice 'required' was provided but no tools were configured"
      );
    }

    if (tools.length > 1) {
      throw new Error(
        "tool_choice 'required' needs a single tool or specify the tool name explicitly"
      );
    }

    return {
      type: "function",
      function: { name: tools[0].function.name },
    };
  }

  if ("name" in toolChoice) {
    return {
      type: "function",
      function: { name: toolChoice.name },
    };
  }

  return toolChoice;
};

/**
 * Lot 4 — Abstraction du provider LLM.
 *
 * Contrôlé par `LLM_PROVIDER` :
 *  - "manus"    (défaut) — comportement historique inchangé : passe par
 *    `forge.manus.im` (ou `BUILT_IN_FORGE_API_URL` si défini), modèle
 *    `gemini-2.5-flash`, paramètre `thinking` propre à ce endpoint.
 *  - "openai"   — endpoint compatible OpenAI (`OPENAI_API_URL`, défaut
 *    `https://api.openai.com`), clé `OPENAI_API_KEY`, modèle `OPENAI_MODEL`
 *    (défaut `gpt-4o-mini`). Aucun appel réseau vers Forge dans ce mode.
 *  - "disabled" — `invokeLLM()` lève une erreur immédiatement, avant tout
 *    `fetch`. Utile pour les tests / environnements sans clé LLM du tout.
 *
 * Le défaut reste "manus" pour ne rien changer au comportement de prod
 * existant tant que personne ne positionne explicitement la variable. Seule
 * exception : en mode autonome (PERFUMUM_PLATFORM=standalone), une variable
 * absente vaut "disabled", puisqu'il n'y a pas de relais Manus à joindre.
 *
 * Les procédures n'appellent pas `invokeLLM` à l'aveugle : elles passent
 * d'abord par `assertLlmAvailable()` (server/_core/aiAvailability.ts).
 */
export type LlmProviderName = "manus" | "openai" | "disabled";

export type LlmProviderConfig = {
  name: LlmProviderName;
  baseUrl: string;
  apiKey: string;
  model: string;
  extraPayload?: Record<string, unknown>;
};

function resolveProviderName(): LlmProviderName {
  const raw = (process.env.LLM_PROVIDER ?? "").trim().toLowerCase();
  if (raw === "openai" || raw === "disabled") return raw;
  // Variable absente : en mode autonome il n'y a pas de relais Manus à
  // appeler, la fonction est donc désactivée (même règle que les
  // notifications). `LLM_PROVIDER=manus` reste respecté s'il est écrit.
  if (raw === "" && isStandalonePlatform) return "disabled";
  return "manus";
}

export function getLlmProvider(): LlmProviderConfig {
  const name = resolveProviderName();

  if (name === "disabled") {
    return { name, baseUrl: "", apiKey: "", model: "" };
  }

  if (name === "openai") {
    return {
      name,
      baseUrl: (process.env.OPENAI_API_URL || "https://api.openai.com").replace(
        /\/$/,
        ""
      ),
      apiKey: process.env.OPENAI_API_KEY ?? "",
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    };
  }

  // "manus" (défaut) — comportement historique inchangé.
  return {
    name,
    baseUrl:
      ENV.forgeApiUrl && ENV.forgeApiUrl.trim().length > 0
        ? ENV.forgeApiUrl.replace(/\/$/, "")
        : "https://forge.manus.im",
    apiKey: ENV.forgeApiKey,
    model: "gemini-2.5-flash",
    extraPayload: {
      thinking: { budget_tokens: 128 },
    },
  };
}

const normalizeResponseFormat = ({
  responseFormat,
  response_format,
  outputSchema,
  output_schema,
}: {
  responseFormat?: ResponseFormat;
  response_format?: ResponseFormat;
  outputSchema?: OutputSchema;
  output_schema?: OutputSchema;
}):
  | { type: "json_schema"; json_schema: JsonSchema }
  | { type: "text" }
  | { type: "json_object" }
  | undefined => {
  const explicitFormat = responseFormat || response_format;
  if (explicitFormat) {
    if (
      explicitFormat.type === "json_schema" &&
      !explicitFormat.json_schema?.schema
    ) {
      throw new Error(
        "responseFormat json_schema requires a defined schema object"
      );
    }
    return explicitFormat;
  }

  const schema = outputSchema || output_schema;
  if (!schema) return undefined;

  if (!schema.name || !schema.schema) {
    throw new Error("outputSchema requires both name and schema");
  }

  return {
    type: "json_schema",
    json_schema: {
      name: schema.name,
      schema: schema.schema,
      ...(typeof schema.strict === "boolean" ? { strict: schema.strict } : {}),
    },
  };
};

export async function invokeLLM(params: InvokeParams): Promise<InvokeResult> {
  const provider = getLlmProvider();

  if (provider.name === "disabled") {
    throw new Error(
      "LLM invocation is disabled (LLM_PROVIDER=disabled) — no network call was made."
    );
  }

  if (!provider.apiKey) {
    throw new Error(
      provider.name === "openai"
        ? "OPENAI_API_KEY is not configured"
        : "BUILT_IN_FORGE_API_KEY is not configured"
    );
  }

  const {
    messages,
    tools,
    toolChoice,
    tool_choice,
    outputSchema,
    output_schema,
    responseFormat,
    response_format,
  } = params;

  const payload: Record<string, unknown> = {
    model: provider.model,
    messages: messages.map(normalizeMessage),
    ...(provider.extraPayload ?? {}),
  };

  if (tools && tools.length > 0) {
    payload.tools = tools;
  }

  const normalizedToolChoice = normalizeToolChoice(
    toolChoice || tool_choice,
    tools
  );
  if (normalizedToolChoice) {
    payload.tool_choice = normalizedToolChoice;
  }

  payload.max_tokens = 32768;

  const normalizedResponseFormat = normalizeResponseFormat({
    responseFormat,
    response_format,
    outputSchema,
    output_schema,
  });

  if (normalizedResponseFormat) {
    payload.response_format = normalizedResponseFormat;
  }

  const response = await fetch(`${provider.baseUrl}/v1/chat/completions`, { signal: outboundSignal(OUTBOUND_LONG_TIMEOUT_MS),
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${provider.apiKey}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `LLM invoke failed: ${response.status} ${response.statusText} – ${errorText}`
    );
  }

  return (await response.json()) as InvokeResult;
}
