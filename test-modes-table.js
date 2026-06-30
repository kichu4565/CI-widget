// Test script to verify service can read from modes table
const { DynamoDBClient, ScanCommand } = require('@aws-sdk/client-dynamodb');
const { marshall, unmarshall } = require('@aws-sdk/util-dynamodb');

const client = new DynamoDBClient({ region: 'us-west-2' });

async function testModesTable() {
  try {
    console.log('=== Testing Modes Table Access ===');

    // Test 1: Get top 10 records
    const scanCommand = new ScanCommand({
      TableName: 'modes',
      Limit: 10
    });

    const result = await client.send(scanCommand);
    console.log('Total items scanned:', result.Count);
    console.log('Sample items:');

    if (result.Items && result.Items.length > 0) {
      const items = result.Items.map(item => unmarshall(item));
      items.forEach((item, index) => {
        console.log(`${index + 1}. did: ${item.did}, currMode: ${item.currMode}`);
      });
    }

    // Test 2: Query for specific device we know exists
    console.log('\n=== Testing Specific Query ===');
    const specificCommand = new ScanCommand({
      TableName: 'modes',
      FilterExpression: 'did = :did',
      ExpressionAttributeValues: marshall({ ':did': '105854.changesetpoint' })
    });

    const specificResult = await client.send(specificCommand);
    console.log('Query for 105854.changesetpoint:');
    console.log('Count:', specificResult.Count);
    if (specificResult.Items && specificResult.Items.length > 0) {
      const item = unmarshall(specificResult.Items[0]);
      console.log('Found:', JSON.stringify(item, null, 2));
    }

  } catch (error) {
    console.error('Error querying modes table:', error);
  }
}

testModesTable();