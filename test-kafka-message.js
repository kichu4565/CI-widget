// Simple script to test Kafka message parsing
const testMessage = {
  siteId: "test-site",
  deviceId: "test-device",
  deviceType: "ahu", // This should be processed
  status: 1,
  timestamp: 1716307200000,
  data: {
    temperature: 24,
    humidity: 50,
    setpoint: 22
  }
};

console.log("=== TEST MESSAGE ===");
console.log("Is Array:", Array.isArray(testMessage));
console.log("Keys:", Object.keys(testMessage));
console.log("Has deviceType:", "deviceType" in testMessage);
console.log("deviceType value:", testMessage.deviceType);
console.log("Full message:", JSON.stringify(testMessage, null, 2));

// Test the parsing logic
function unwrapCandidates(parsed) {
  if (Array.isArray(parsed)) {
    return parsed;
  }

  if (typeof parsed === 'object' && parsed !== null) {
    // Check for payload wrapper
    for (const key of ['payload', 'message', 'body']) {
      const wrapped = parsed[key];
      if (typeof wrapped === 'string') {
        try {
          return unwrapCandidates(JSON.parse(wrapped));
        } catch {
          return [];
        }
      }
      if (wrapped !== undefined) {
        return unwrapCandidates(wrapped);
      }
    }

    // Check for collection fields
    for (const key of ['records', 'events', 'packets']) {
      const collection = parsed[key];
      if (Array.isArray(collection)) {
        return collection;
      }
    }

    // Check for data array
    if (Array.isArray(parsed.data) && !parsed.deviceId && !parsed.componentId) {
      return parsed.data;
    }

    return [parsed];
  }

  return [];
}

const candidates = unwrapCandidates(testMessage);
console.log("\n=== UNWRAPPED CANDIDATES ===");
console.log("Number of candidates:", candidates.length);
console.log("First candidate:", JSON.stringify(candidates[0], null, 2));