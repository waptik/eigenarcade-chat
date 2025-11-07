import { privateKeyToAccount, mnemonicToAccount } from "viem/accounts";
// import { createWalletClient, http } from "viem";
// import { mainnet } from "viem/chains";

interface GrantMessageResponse {
  success: boolean;
  message: string;
  address: string;
}

interface GrantStatusResponse {
  success: boolean;
  tokenCount: number;
  address: string;
  hasGrant: boolean;
}

const SERVER_URL = "https://determinal-api.eigenarcade.com";

// Get environment variables
const PRIVATE_KEY = process.env.PRIVATE_KEY;
const MNEMONIC = process.env.MNEMONIC;
const ACCOUNT_ADDRESS = process.env.ACCOUNT_ADDRESS;
const ACCOUNT_INDEX = process.env.ACCOUNT_INDEX
  ? parseInt(process.env.ACCOUNT_INDEX, 10)
  : 0;

if (!PRIVATE_KEY && !MNEMONIC) {
  throw new Error(
    "Either PRIVATE_KEY or MNEMONIC environment variable is required"
  );
}

if (PRIVATE_KEY && MNEMONIC) {
  throw new Error(
    "Cannot use both PRIVATE_KEY and MNEMONIC. Please specify only one."
  );
}

/**
 * Creates an account from either a private key or mnemonic phrase
 */
function createAccount() {
  if (PRIVATE_KEY) {
    return privateKeyToAccount(PRIVATE_KEY as `0x${string}`);
  } else if (MNEMONIC) {
    return mnemonicToAccount(MNEMONIC, {
      accountIndex: ACCOUNT_INDEX,
    });
  }
  throw new Error("Unable to create account");
}

async function checkGrantStatus(address: string): Promise<GrantStatusResponse> {
  const response = await fetch(`${SERVER_URL}/checkGrant?address=${address}`);
  const data = (await response.json()) as GrantStatusResponse;
  if (!data.success) {
    throw new Error("Failed to check grant status");
  }
  return data;
}

async function getGrantMessage(address: string) {
  const response = await fetch(`${SERVER_URL}/message?address=${address}`);
  const data = (await response.json()) as GrantMessageResponse;
  if (!data.success) {
    throw new Error(data.message);
  }
  return data.message;
}

async function signMessage(message: string, account: any) {
  return await account.signMessage({ message });
}

async function callChatCompletions(
  message: string,
  grantMessage: string,
  grantSignature: string,
  walletAddress: string
) {
  const body = {
    messages: [{ role: "user", content: message }],
    model: "gpt-oss-120b-f16",
    max_tokens: 150,
    seed: 42,
    grantMessage,
    grantSignature,
    walletAddress,
  };
  console.log("[callChatCompletions] >> Body:", body);

  const response = await fetch(`${SERVER_URL}/api/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  return await response.json();
}

// Complete flow
async function main() {
  const account = createAccount();
  // Use provided address or derive from account
  const walletAddress = ACCOUNT_ADDRESS || account.address;

  // Step 0: Check grant status first
  console.log("Step 0: Checking grant status...");
  const grantStatus = await checkGrantStatus(walletAddress);
  console.log("Step 1: Grant status:", {
    hasGrant: grantStatus.hasGrant,
    tokenCount: grantStatus.tokenCount,
    address: grantStatus.address,
  });

  // If no grant, stop here - don't proceed with chat
  if (!grantStatus.hasGrant) {
    throw new Error(
      `No active grant found for address ${walletAddress}. Please obtain a grant first.`
    );
  }

  console.log(
    `Step 2.1: Active grant found with ${grantStatus.tokenCount} tokens available.`
  );

  // Step 3: Get grant message (always needed, even if user has grant)
  const grantMessage = await getGrantMessage(walletAddress);
  console.log("Step 3: Grant message:", grantMessage);

  // Step 4: Sign the message
  const grantSignature = await signMessage(grantMessage, account);
  console.log("Step 4: Signature:", grantSignature);

  // Step 5: Make API call
  const response = await callChatCompletions(
    "Hello, how are you?",
    grantMessage,
    grantSignature,
    walletAddress
  );

  console.log("Step 5: Response:", response);
}

main().catch(console.error);
