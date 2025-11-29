const axios = require("axios");
const { v4: uuidv4 } = require("uuid");
const { generateEmbedding } = require("./openrouterClient");

const PINECONE_API_KEY = process.env.PINECONE_API_KEY;
const PINECONE_ENVIRONMENT = process.env.PINECONE_ENVIRONMENT;

if (!PINECONE_API_KEY || !PINECONE_ENVIRONMENT) {
  console.warn("⚠️ Pinecone API key or environment not set");
}

const BASE_URL = "https://galuxium-chat-index-b6z7vs2.svc.aped-4627-b74a.pinecone.io";
const EXPECTED_DIM = 3072; // embedding dimension

/* ----------------------------------------------------------
   Generate a valid vector (embedding or fallback)
----------------------------------------------------------- */
async function getEmbeddingSafe(text) {
  if (!text || typeof text !== "string") {
    console.error("❌ Invalid text for embedding:", text);
    return new Array(EXPECTED_DIM).fill(0);
  }

  try {
    const embedding = await generateEmbedding(text);

    // validate dimensions
    if (!Array.isArray(embedding) || embedding.length !== EXPECTED_DIM) {
      console.warn("⚠️ Embedding returned wrong dimension. Using fallback.");
      return new Array(EXPECTED_DIM).fill(0);
    }

    return embedding;
  } catch (err) {
    console.error("❌ Embedding generation failed:", err.message);
    return new Array(EXPECTED_DIM).fill(0);
  }
}

/* ----------------------------------------------------------
   UPSERT message into Pinecone (per-user namespace)
----------------------------------------------------------- */
async function upsertMessageToPinecone(userId, messageId, text) {
  const vectorId = messageId || uuidv4();
  const embedding = await getEmbeddingSafe(text);

  const payload = {
    vectors: [
      {
        id: vectorId,
        values: embedding,
        metadata: {
          text,
          userId,
          timestamp: Date.now(),
        },
      },
    ],
    namespace: userId,
  };

  try {
    const res = await axios.post(`${BASE_URL}/vectors/upsert`, payload, {
      headers: {
        "Api-Key": PINECONE_API_KEY,
        "Content-Type": "application/json",
      },
    });

    return res.data;
  } catch (error) {
    console.error("❌ Pinecone upsert error:", error.response?.data || error.message);
    throw error;
  }
}

/* ----------------------------------------------------------
   QUERY Pinecone for relevant messages (per-user namespace)
----------------------------------------------------------- */
async function retrieveRelevantMessages(userId, query, topK = 5) {
  const embedding = await getEmbeddingSafe(query);

  const payload = {
    vector: embedding,
    topK,
    includeMetadata: true,
    namespace: userId,
  };

  try {
    const res = await axios.post(`${BASE_URL}/query`, payload, {
      headers: {
        "Api-Key": PINECONE_API_KEY,
        "Content-Type": "application/json",
      },
    });

    return (res.data.matches || []).map((m) => m.metadata.text);
  } catch (error) {
    console.error("❌ Pinecone query error:", error.response?.data || error.message);
    return []; // fail gracefully
  }
}

module.exports = { upsertMessageToPinecone, retrieveRelevantMessages };
