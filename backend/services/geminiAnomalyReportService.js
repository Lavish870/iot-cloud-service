/* =========================================================
   CURA GEMINI ANOMALY REPORT SERVICE

   Responsibilities:
   1. Receive a detected anomaly.
   2. Send anomaly context to Gemini.
   3. Generate a structured AI diagnostic report.
   4. Validate the generated report.
   5. Return the report to the caller.

   This service does not detect anomalies
   or directly write to MongoDB.
========================================================= */

const GEMINI_MODEL =
  process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

/* =========================================================
   GEMINI CLIENT
========================================================= */

let geminiClient = null;
let reportSchema = null;

async function getGeminiClient() {
  if (geminiClient && reportSchema) {
    return geminiClient;
  }

  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is missing in backend/.env"
    );
  }

  const {
    GoogleGenAI,
    Type,
  } = await import("@google/genai");

  geminiClient = new GoogleGenAI({
    apiKey,
  });

  reportSchema = buildReportSchema(Type);

  return geminiClient;
}

/* =========================================================
   REPORT RESPONSE SCHEMA

   Uses official Google Gen AI SDK Type constants.
========================================================= */

function buildReportSchema(Type) {
  return {
    type: Type.OBJECT,

    properties: {
      title: {
        type: Type.STRING,
      },

      summary: {
        type: Type.STRING,
      },

      possibleCauses: {
        type: Type.ARRAY,

        items: {
          type: Type.OBJECT,

          properties: {
            cause: {
              type: Type.STRING,
            },

            likelihood: {
              type: Type.STRING,

              enum: [
                "low",
                "medium",
                "high",
              ],
            },

            reasoning: {
              type: Type.STRING,
            },
          },

          required: [
            "cause",
            "likelihood",
            "reasoning",
          ],
        },
      },

      recommendedActions: {
        type: Type.ARRAY,

        items: {
          type: Type.STRING,
        },
      },

      impact: {
        type: Type.STRING,
      },

      confidence: {
        type: Type.STRING,

        enum: [
          "low",
          "medium",
          "high",
        ],
      },

      severityAssessment: {
        type: Type.STRING,

        enum: [
          "warning",
          "high",
          "critical",
        ],
      },

      limitations: {
        type: Type.STRING,
      },
    },

    required: [
      "title",
      "summary",
      "possibleCauses",
      "recommendedActions",
      "impact",
      "confidence",
      "severityAssessment",
      "limitations",
    ],
  };
}

/* =========================================================
   ANOMALY CONTEXT VALIDATION
========================================================= */

function prepareAnomalyContext(anomaly) {
  if (!anomaly || typeof anomaly !== "object") {
    throw new Error("Invalid anomaly information.");
  }

  const numericFields = [
    "observedValue",
    "baselineMedian",
    "anomalyScore",
    "modifiedZScore",
    "sampleCount",
  ];

  for (const field of numericFields) {
    if (
      typeof anomaly[field] !== "number" ||
      !Number.isFinite(anomaly[field])
    ) {
      throw new Error(
        `Invalid anomaly field: ${field}`
      );
    }
  }

  if (
    !["high", "low"].includes(anomaly.direction)
  ) {
    throw new Error("Invalid anomaly direction.");
  }

  return {
    deviceId: String(
      anomaly.deviceId || "Unknown"
    ).slice(0, 64),

    deviceName: String(
      anomaly.deviceName || "IoT Device"
    ).slice(0, 120),

    sensorId: String(
      anomaly.sensorId || "Unknown"
    ).slice(0, 80),

    sensorName: String(
      anomaly.sensorName || "Sensor"
    ).slice(0, 80),

    metricKey: String(
      anomaly.metricKey || "Unknown"
    ).slice(0, 80),

    metricLabel: String(
      anomaly.metricLabel || "Unknown"
    ).slice(0, 80),

    unit: String(
      anomaly.unit || ""
    ).slice(0, 20),

    observedValue: anomaly.observedValue,

    baselineMedian: anomaly.baselineMedian,

    anomalyScore: anomaly.anomalyScore,

    modifiedZScore: anomaly.modifiedZScore,

    sampleCount: anomaly.sampleCount,

    direction: anomaly.direction,

    statisticalSeverity:
      anomaly.severity || "warning",

    occurrences:
      Number.isInteger(anomaly.occurrences) &&
      anomaly.occurrences > 0
        ? anomaly.occurrences
        : 1,

    detectedAt: anomaly.detectedAt
      ? new Date(anomaly.detectedAt).toISOString()
      : new Date().toISOString(),
  };
}

/* =========================================================
   BUILD GEMINI ANALYSIS PROMPT
========================================================= */

function buildAnalysisPrompt(context) {
  return `
You are CURA, an AI assistant specializing
in IoT sensor diagnostics.

Analyze the following statistically detected
IoT sensor anomaly.

ANOMALY INFORMATION:

${JSON.stringify(context, null, 2)}

YOUR TASK:

1. Explain what happened in simple language.
2. Identify up to 4 plausible causes.
3. Explain why each cause may be responsible.
4. Assign likelihood to each cause:
   low, medium, or high.
5. Recommend safe and practical troubleshooting steps.
6. Explain the potential impact if the issue continues.
7. Assess your confidence in the analysis.
8. Provide an independent severity assessment.
9. Mention limitations in the available evidence.

IMPORTANT RULES:

- The anomaly has already been detected by CURA's
  statistical detection engine.
- Do not claim any possible cause is confirmed.
- Do not invent hardware failures or environmental conditions.
- Do not claim that you physically inspected the hardware.
- Use observed values and historical baseline as evidence.
- Clearly distinguish possibilities from confirmed facts.
- Do not recommend dangerous electrical work.
- Keep explanations understandable for beginners.
- Do not change the original statistical detection result.
- Return only structured JSON matching the supplied schema.
`;
}

/* =========================================================
   RESPONSE VALIDATION
========================================================= */

function validateReport(report) {
  if (!report || typeof report !== "object") {
    throw new Error(
      "Gemini returned an invalid report."
    );
  }

  const requiredStrings = [
    "title",
    "summary",
    "impact",
    "confidence",
    "severityAssessment",
    "limitations",
  ];

  for (const field of requiredStrings) {
    if (
      typeof report[field] !== "string" ||
      !report[field].trim()
    ) {
      throw new Error(
        `Gemini report is missing: ${field}`
      );
    }
  }

  if (
    !["low", "medium", "high"].includes(
      report.confidence
    )
  ) {
    throw new Error(
      "Invalid report confidence."
    );
  }

  if (
    !["warning", "high", "critical"].includes(
      report.severityAssessment
    )
  ) {
    throw new Error(
      "Invalid report severity."
    );
  }

  if (
    !Array.isArray(report.possibleCauses) ||
    !Array.isArray(report.recommendedActions)
  ) {
    throw new Error(
      "Invalid report arrays."
    );
  }

  const possibleCauses = report.possibleCauses
    .slice(0, 4)
    .map((item) => {
      if (
        !item ||
        typeof item.cause !== "string" ||
        typeof item.reasoning !== "string"
      ) {
        throw new Error(
          "Invalid possible cause."
        );
      }

      return {
        cause: item.cause.trim().slice(0, 300),

        likelihood: [
          "low",
          "medium",
          "high",
        ].includes(item.likelihood)
          ? item.likelihood
          : "low",

        reasoning: item.reasoning
          .trim()
          .slice(0, 1000),
      };
    });

  const recommendedActions = report.recommendedActions
    .slice(0, 8)
    .map((action) => {
      if (
        typeof action !== "string" ||
        !action.trim()
      ) {
        throw new Error(
          "Invalid recommended action."
        );
      }

      return action.trim().slice(0, 500);
    });

  return {
    title: report.title.trim().slice(0, 150),

    summary: report.summary.trim().slice(0, 2000),

    possibleCauses,

    recommendedActions,

    impact: report.impact.trim().slice(0, 1500),

    confidence: report.confidence,

    severityAssessment: report.severityAssessment,

    limitations: report.limitations.trim().slice(0, 1000),
  };
}

/* =========================================================
   GEMINI ANOMALY REPORT SERVICE
========================================================= */

function createGeminiAnomalyReportService() {

  async function generateReport(anomaly) {
    const context = prepareAnomalyContext(anomaly);

    const ai = await getGeminiClient();

    const prompt = buildAnalysisPrompt(context);

    console.log(
      "[GEMINI] Generating anomaly report...",
      {
        device: context.deviceId,
        metric: context.metricKey,
        model: GEMINI_MODEL,
      }
    );

    try {
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,

        contents: prompt,

        config: {
          temperature: 0.2,

          maxOutputTokens: 1200,

          responseMimeType: "application/json",

          responseJsonSchema: reportSchema,
        },
      });

      if (
        !response ||
        typeof response.text !== "string" ||
        !response.text.trim()
      ) {
        throw new Error(
          "Gemini returned an empty response."
        );
      }

      let parsedReport;

      try {
        parsedReport = JSON.parse(response.text);
      } catch {
        throw new Error(
          "Gemini returned invalid JSON."
        );
      }

      const validatedReport =
        validateReport(parsedReport);

      console.log(
        "[GEMINI] Anomaly report generated successfully.",
        {
          device: context.deviceId,
          metric: context.metricKey,
          model: GEMINI_MODEL,
        }
      );

      return {
        ...validatedReport,

        model: GEMINI_MODEL,

        generatedAt: new Date(),
      };

    } catch (error) {
      console.error(
        "[GEMINI] API request failed:",
        {
          model: GEMINI_MODEL,
          message: error.message,
          status: error.status || error.statusCode || null,
        }
      );

      throw error;
    }
  }

  return {
    generateReport,
  };
}

module.exports = createGeminiAnomalyReportService;