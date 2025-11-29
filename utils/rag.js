
const { pinecone, initPinecone } = require("./pineconeClient");
const { generateEmbedding } = require("./openrouterClient");

// Initialize Pinecone index
let index;
async function initIndex(indexName) {
  await initPinecone();
  index = pinecone.Index(indexName);
  return index;
}

// Upsert messages to Pinecone
async function upsertMessageToPinecone(messageId, text) {
  if (!index) await initIndex();

  const embedding = await generateEmbedding(text); // OpenRouter embedding
  await index.upsert({
    upsertRequest: {
      vectors: [
        {
          id: messageId,
          values: embedding,
          metadata: { text },
        },
      ],
    },
  });
  console.log("✅ Message upserted to Pinecone", messageId);
}

// Retrieve top-k similar messages
async function retrieveRelevantMessages(query, k = 5) {
  if (!index) await initIndex();
  const queryEmbedding = await generateEmbedding(query);

  const result = await index.query({
    queryRequest: {
      vector: queryEmbedding,
      topK: k,
      includeMetadata: true,
    },
  });

  return result.matches.map((m) => m.metadata.text);
}

// Generate RAG response
async function generateRAGResponse(userMessages, modelSlug = "gpt-4o-mini") {
  const retrievedContext = await retrieveRelevantMessages(userMessages.slice(-1)[0].content);
  const contextText = retrievedContext.join("\n");

  const messagesWithContext = [
    {
      role: "system",
      content: `You are Galuxium assistant. Use the following context to answer:\n${contextText}`,
    },
    ...userMessages,
  ];

  // Use OpenRouter for chat completion
  const { createChatCompletion } = require("./openrouterClient");
  const response = await createChatCompletion({ model: modelSlug, messages: messagesWithContext });
  return response;
}

module.exports = { upsertMessageToPinecone, retrieveRelevantMessages, generateRAGResponse };
