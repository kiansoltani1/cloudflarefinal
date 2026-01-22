# Local Testing Guide for Escalation Radar

## Prerequisites

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Make sure you have Wrangler CLI installed:**
   ```bash
   npm install -g wrangler
   # OR use the local version: npx wrangler
   ```

## Step 1: Set Up Local Database

Run the database migrations locally to create the `feedback` table:

```bash
wrangler d1 migrations apply feedback_db --local
```

This will create a local SQLite database file (usually in `.wrangler/state/v3/d1/`).

## Step 2: Start the Development Server

Start the local development server:

```bash
npm run dev
```

Or:

```bash
npm start
```

The server will start at `http://localhost:8787` (or another port if 8787 is taken).

## Step 3: Test the Dashboard

Open your browser and visit:
```
http://localhost:8787/
```

You should see the Escalation Radar dashboard (initially empty if no feedback has been submitted).

## Step 4: Submit Test Feedback

### Option A: Using the Submit Script

Run the provided script to submit mock feedback:

```bash
./submit-feedback.sh
```

Or if the script isn't executable:

```bash
bash submit-feedback.sh
```

This will submit 10 sample feedback items with different escalation levels.

### Option B: Using curl

Submit feedback manually using curl:

```bash
curl -X POST http://localhost:8787/api/feedback \
  -H "Content-Type: application/json" \
  -d '{
    "source": "Support Ticket #1234",
    "message": "Multiple enterprise customers cannot access their accounts due to authentication failures. Revenue is at risk."
  }'
```

### Option C: Using a REST Client

Use Postman, Insomnia, or any REST client to POST to:
- **URL:** `http://localhost:8787/api/feedback`
- **Method:** POST
- **Headers:** `Content-Type: application/json`
- **Body:**
  ```json
  {
    "source": "User Feedback Form",
    "message": "The search functionality is really slow and sometimes returns no results."
  }
  ```

## Step 5: View Results

After submitting feedback, refresh the dashboard at `http://localhost:8787/` to see:
- Feedback items grouped by escalation level (RED/YELLOW/GREEN)
- AI-generated blurbs explaining the classification
- Easy win indicators (⭐)
- Source information for each item

## Testing Different Scenarios

### Test RED Escalation
```bash
curl -X POST http://localhost:8787/api/feedback \
  -H "Content-Type: application/json" \
  -d '{
    "source": "Security Alert",
    "message": "Critical security vulnerability detected - user data is being exposed without authentication."
  }'
```

### Test YELLOW Escalation
```bash
curl -X POST http://localhost:8787/api/feedback \
  -H "Content-Type: application/json" \
  -d '{
    "source": "Feature Request",
    "message": "Would be great to have bulk edit capabilities for managing multiple items at once."
  }'
```

### Test GREEN Escalation
```bash
curl -X POST http://localhost:8787/api/feedback \
  -H "Content-Type: application/json" \
  -d '{
    "source": "Customer Survey",
    "message": "Love the new dark mode feature! It makes working late nights much easier."
  }'
```

### Test Easy Win
```bash
curl -X POST http://localhost:8787/api/feedback \
  -H "Content-Type: application/json" \
  -d '{
    "source": "Support Ticket",
    "message": "There is a typo on the login page - it says recieve instead of receive."
  }'
```

## Local vs Remote AI

- **Local mode:** The mock classifier will be used (keyword-based classification)
- **Remote mode:** Workers AI will be used (requires Cloudflare account and AI binding)

The code automatically falls back to the mock classifier if the AI binding is not available locally.

## Troubleshooting

### Database Table Missing Error

If you see "Database Table Missing" error:
```bash
wrangler d1 migrations apply feedback_db --local
```

### Port Already in Use

If port 8787 is taken, Wrangler will automatically use the next available port. Check the terminal output for the actual URL.

### Clear Local Database

To start fresh, delete the local database:
```bash
rm -rf .wrangler/state/v3/d1/
wrangler d1 migrations apply feedback_db --local
```

## Viewing Local Database

You can query the local database directly:

```bash
wrangler d1 execute feedback_db --local --command "SELECT * FROM feedback"
```

## Next Steps

Once local testing is successful:
1. Deploy to Cloudflare: `npm run deploy`
2. Run migrations on remote database: `wrangler d1 migrations apply feedback_db --remote`
3. Test the deployed version at your Cloudflare Workers URL
