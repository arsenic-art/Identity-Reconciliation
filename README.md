# Identity Reconciliation Service

A web service for identifying and tracking customer contacts across multiple purchases, linking them based on email and phone number.

## Live API

**Endpoint:** `https://identity-reconciliation-qetp.onrender.com/identify`

## Features

- Identifies and links customer contacts based on email and phone number
- Maintains primary and secondary contact relationships
- Consolidates contact information across multiple interactions
- PostgreSQL database with Prisma ORM
- RESTful API built with Express.js and TypeScript

## Tech Stack

- **Runtime:** Node.js with TypeScript
- **Framework:** Express.js
- **Database:** PostgreSQL
- **ORM:** Prisma
- **Deployment:** Render

## API Usage

### Endpoint: POST /identify

Identifies a contact based on email and/or phone number.

**Request:**
```json
{
  "email": "user@example.com",
  "phoneNumber": "1234567890"
}
```

**Response:**
```json
{
  "contact": {
    "primaryContactId": 1,
    "emails": ["user@example.com"],
    "phoneNumbers": ["1234567890"],
    "secondaryContactIds": []
  }
}
```

### Example with cURL

```bash
curl -X POST https://identity-reconciliation-qetp.onrender.com/identify \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "phoneNumber": "1234567890"
  }'
```

## Local Development

### Prerequisites

- Node.js (v18 or higher)
- PostgreSQL database
- npm or yarn

### Setup

1. Clone the repository:
```bash
git clone https://github.com/arsenic-art/Identity-Reconciliation.git
cd Identity-Reconciliation
```

2. Install dependencies:
```bash
npm install
```

3. Set up environment variables:
Create a `.env` file in the root directory:
```env
DATABASE_URL="postgresql://user:password@localhost:5432/dbname"
PORT=3000
```

4. Run database migrations:
```bash
npm run prisma:migrate
```

5. Generate Prisma client:
```bash
npm run prisma:generate
```

6. Start development server:
```bash
npm run dev
```

The server will start at `http://localhost:3000`

## Scripts

- `npm run dev` - Start development server with ts-node
- `npm run build` - Compile TypeScript to JavaScript
- `npm start` - Run production server
- `npm run prisma:generate` - Generate Prisma client
- `npm run prisma:migrate` - Run database migrations
- `npm run prisma:studio` - Open Prisma Studio (database GUI)

## Database Schema

### Contact Model

| Field | Type | Description |
|-------|------|-------------|
| id | Int | Primary key |
| phoneNumber | String? | Contact phone number |
| email | String? | Contact email |
| linkedId | Int? | Reference to primary contact |
| linkPrecedence | String | "primary" or "secondary" |
| createdAt | DateTime | Creation timestamp |
| updatedAt | DateTime | Last update timestamp |
| deletedAt | DateTime? | Soft delete timestamp |

## Deployment

The service is deployed on Render with the following configuration:

- **Build Command:** `npm install && npx prisma generate && npm run build`
- **Start Command:** `node dist/index.js`
- **Environment Variables:** `DATABASE_URL`, `PORT`

## Project Structure

```
.
├── prisma/
│   ├── migrations/          # Database migrations
│   └── schema.prisma        # Prisma schema definition
├── src/
│   ├── routes/              # API route handlers
│   ├── services/            # Business logic
│   ├── types/               # TypeScript type definitions
│   └── index.ts             # Application entry point
├── .env                     # Environment variables (not in git)
├── .gitignore
├── package.json
├── tsconfig.json
└── README.md
```
