# NoQs Digital - Task 7 Full-Stack Ecosystem

Connects the front-end customer billing interface, Express REST API, and MySQL database (using the Task 6 `merchants`, `branches`, `menu_items`, `menu_variations`, `orders`, and `order_items` schema).

## Project Structure
- `database/schema.sql` & `database/seed.sql`: Relational MySQL schema, compound indexes, and sample seed data.
- `backend/config/db.js`: `mysql2/promise` connection pool, parameterized `executeQuery`, and ACID `withTransaction` helper.
- `backend/models/`: Object-relational model layer (`merchantModel.js`, `menuModel.js`, `orderModel.js`) using `?` parameterized placeholders (zero raw string concatenation).
- `backend/routes/`: REST endpoints (`/api/merchants`, `/api/menu`, `/api/orders`).
- `backend/server.js`: Express app with strict `cors` origin whitelisting (`ALLOWED_ORIGINS`).
- `frontend/`: Customer ordering & billing UI (`index.html`, `app.js`, `styles.css`).

## Setup & Run
1. **Load MySQL Schema & Seed Data**:
   Run `database/schema.sql` and `database/seed.sql` in your MySQL server.
2. **Configure & Start Backend** (`http://localhost:4000`):
   ```powershell
   cd backend
   copy .env.example .env
   # Edit .env with your MySQL credentials
   npm install
   npm start
   ```
3. **Serve Frontend on an Authorized Origin** (`http://localhost:3000`):
   ```powershell
   cd frontend
   npx serve -l 3000
   ```
   Open `http://localhost:3000` in your browser. Requests from origins not listed in `ALLOWED_ORIGINS` are blocked by the server's CORS policy.
