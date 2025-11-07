# EigenArcade Chat Client

A Bun project for interacting with the EigenArcade chat API using Ethereum
wallet signing via viem.

## Setup

1. Install dependencies:

```bash
bun install
```

2. Configure environment variables:
   - Copy `.env.example` to `.env`
   - **REQUIRED**: Fill in either `PRIVATE_KEY` OR `MNEMONIC` (you must provide one, but not both):
   ```env
   # Option 1: Use private key
   PRIVATE_KEY=0x...
   ACCOUNT_ADDRESS=0x...  # Optional, will be derived if not provided

   # Option 2: Use mnemonic phrase (alternative to private key)
   MNEMONIC=word1 word2 word3 ... word12
   ACCOUNT_INDEX=0  # Optional, defaults to 0
   ACCOUNT_ADDRESS=0x...  # Optional, will be derived if not provided
   ```

## Usage

Run the application:

```bash
bun run dev
```

Or:

```bash
bun run src/index.ts
```

## How it works

1. **Check Grant Status**: Verifies that you have an active grant before proceeding
2. **Get Grant Message**: Fetches a message from the EigenArcade API that needs to be signed
3. **Sign Message**: Uses viem to sign the grant message with your private key or mnemonic-derived account
4. **Chat Completion**: Makes an authenticated API call to the chat completions endpoint

The application will automatically check your grant status first. If no active grant is found, it will stop with an error message. If a grant exists, it will proceed to get the grant message, sign it, and make the chat request.

## Environment Variables

### Required (choose ONE - either PRIVATE_KEY or MNEMONIC):

You must provide **either** a private key **OR** a mnemonic phrase, but not both.

- `PRIVATE_KEY`: Your Ethereum private key (must start with `0x`) - **OR**
- `MNEMONIC`: Your 12 or 24 word mnemonic phrase (space-separated)

### Optional:

- `ACCOUNT_ADDRESS`: Your Ethereum account address (must start with `0x`). If not provided, it will be automatically derived from the private key or mnemonic.
- `ACCOUNT_INDEX`: Account index to use when deriving from mnemonic (defaults to 0). Useful for HD wallets with multiple accounts. Only used when `MNEMONIC` is provided.

## Security Note

⚠️ **Never commit your `.env` file to version control!** It contains sensitive
private key or mnemonic phrase information.
