import {
  privateKeyToAccount,
  mnemonicToAccount,
  HDAccount,
} from "viem/accounts";
import { createWalletClient, http, PrivateKeyAccount } from "viem";
import { base } from "viem/chains";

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
 * Searches for an account matching the target address using various derivation paths
 * Uniswap Wallet and other wallets may use different derivation path patterns
 */
function findAccountForAddress(
  mnemonic: string,
  targetAddress: string,
  maxSearch: number = 50
): { account: HDAccount; path: string; index: number; pattern: string } | null {
  const targetAddrLower = targetAddress.toLowerCase();

  // Try different derivation path patterns that wallets commonly use
  const pathPatterns = [
    {
      name: "Standard BIP44",
      description: "m/44'/60'/0'/0/{index}",
      pattern: (i: number) => `m/44'/60'/0'/0/${i}`,
    },
    {
      name: "Account Index Variant",
      description: "m/44'/60'/{index}'/0/0",
      pattern: (i: number) => `m/44'/60'/${i}'/0/0`,
    },
    {
      name: "Change Index Variant",
      description: "m/44'/60'/0'/{index}/0",
      pattern: (i: number) => `m/44'/60'/0'/${i}/0`,
    },
    {
      name: "Hardened Address Index",
      description: "m/44'/60'/0'/0'/{index}",
      pattern: (i: number) => `m/44'/60'/0'/0'/${i}`,
    },
  ];

  for (const { name, description, pattern } of pathPatterns) {
    for (let i = 0; i < maxSearch; i++) {
      try {
        const path = pattern(i) as `m/44'/60'/${string}`;
        // Use mnemonicToAccount with the path option
        const account = mnemonicToAccount(mnemonic, { path });

        if (account.address.toLowerCase() === targetAddrLower) {
          return {
            account,
            path,
            index: i,
            pattern: `${name} (${description})`,
          };
        }
      } catch (error) {
        // Continue to next path/index if derivation fails
        continue;
      }
    }
  }

  return null;
}

/**
 * Creates an account from either a private key or mnemonic phrase
 * If ACCOUNT_ADDRESS is provided with mnemonic, searches for matching account
 */
function createAccount(): PrivateKeyAccount | HDAccount {
  if (PRIVATE_KEY) {
    return privateKeyToAccount(PRIVATE_KEY as `0x${string}`);
  } else if (MNEMONIC) {
    // If ACCOUNT_ADDRESS is provided, search for matching account
    if (ACCOUNT_ADDRESS) {
      console.log(
        `Searching for account matching address: ${ACCOUNT_ADDRESS}...`
      );
      const found = findAccountForAddress(MNEMONIC, ACCOUNT_ADDRESS);
      if (found) {
        console.log(`Found matching account using pattern: ${found.pattern}`);
        console.log(`Account path: ${found.path} (index: ${found.index})`);
        return found.account;
      } else {
        throw new Error(
          `Could not find account matching address ${ACCOUNT_ADDRESS} in common derivation paths. ` +
            `Please verify your mnemonic and address are correct, or use PRIVATE_KEY instead.`
        );
      }
    }
    // Default: use standard mnemonicToAccount (index 0)
    return mnemonicToAccount(MNEMONIC);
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
  console.log("[main] >> Account address:", account.address);

  // Use provided address or derive from account
  const walletAddress = ACCOUNT_ADDRESS || account.address;

  // Validate that account address matches wallet address
  if (
    ACCOUNT_ADDRESS &&
    account.address.toLowerCase() !== ACCOUNT_ADDRESS.toLowerCase()
  ) {
    throw new Error(
      `Account address mismatch! ` +
        `Expected: ${ACCOUNT_ADDRESS}, ` +
        `Got: ${account.address}. ` +
        `Please verify your mnemonic and ACCOUNT_ADDRESS are correct.`
    );
  }

  console.log(`[main] >> Using wallet address: ${walletAddress}`);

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
