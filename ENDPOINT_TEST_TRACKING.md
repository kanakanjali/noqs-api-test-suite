# NoQs Digital — Endpoint Request Evaluation Tracking Sheet

| Test ID | Method | Endpoint | Scenario | Expected Status | Expected Headers | Expected JSON Schema / Payload | DB Mocked | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| API-01 | `GET` | `/api/health` | Healthy DB ping with allowed CORS origin | `200` | `Content-Type: application/json`, `Access-Control-Allow-Origin: http://localhost:3000` | `{ status: 'ok', database: 'connected', allowedOrigins: string[] }` | Yes (`testConnection`) | Pass |
| API-02 | `GET` | `/api/health` | Database ping failure | `503` | `Content-Type: application/json` | `{ status: 'degraded', database: 'disconnected', message: string }` | Yes (`testConnection`) | Pass |
| API-03 | `GET` | `/api/health` | Unauthorized CORS origin | `403` | `Content-Type: application/json` | `{ error: 'CORS policy blocked...' }` | N/A | Pass |
| API-04 | `GET` | `/api/merchants` | Fetch active merchants | `200` | `Content-Type: application/json` | `{ data: Merchant[] }` | Yes (`executeQuery`) | Pass |
| API-05 | `GET` | `/api/merchants` | Database query error | `500` | `Content-Type: application/json` | `{ error: string }` | Yes (`executeQuery`) | Pass |
| API-06 | `GET` | `/api/merchants/:merchantId/branches` | Valid `merchantId` | `200` | `Content-Type: application/json` | `{ data: Branch[] }` | Yes (`executeQuery`) | Pass |
| API-07 | `GET` | `/api/merchants/:merchantId/branches` | Invalid `merchantId` (`abc`) | `400` | `Content-Type: application/json` | `{ error: 'Invalid merchantId parameter.' }` | Yes (no call) | Pass |
| API-08 | `GET` | `/api/merchants/billing-summary` | Filter by `merchantCode=NOQS01` | `200` | `Content-Type: application/json` | `{ data: BillingSummary[] }` | Yes (`executeQuery`) | Pass |
| API-09 | `GET` | `/api/menu/merchant/:merchantId` | Valid `merchantId` | `200` | `Content-Type: application/json` | `{ data: MenuVariation[] }` | Yes (`executeQuery`) | Pass |
| API-10 | `GET` | `/api/menu/merchant/:merchantId` | Non-positive `merchantId` (`0`) | `400` | `Content-Type: application/json` | `{ error: 'Invalid merchantId parameter.' }` | Yes (no call) | Pass |
| API-11 | `GET` | `/api/orders` | Valid `branchId` & `status` filter | `200` | `Content-Type: application/json` | `{ data: Order[] }` | Yes (`executeQuery`) | Pass |
| API-12 | `GET` | `/api/orders` | Missing `branchId` query param | `400` | `Content-Type: application/json` | `{ error: 'Valid branchId query parameter is required.' }` | Yes (no call) | Pass |
| API-13 | `GET` | `/api/orders/:orderId` | Existing `orderId` with items | `200` | `Content-Type: application/json` | `{ data: { ...Order, items: OrderItem[] } }` | Yes (`executeQuery`) | Pass |
| API-14 | `GET` | `/api/orders/:orderId` | Non-existent `orderId` | `404` | `Content-Type: application/json` | `{ error: 'Order not found.' }` | Yes (`executeQuery`) | Pass |
| API-15 | `GET` | `/api/orders/:orderId` | Invalid `orderId` (`not-a-number`) | `400` | `Content-Type: application/json` | `{ error: 'Invalid orderId parameter.' }` | Yes (no call) | Pass |
| API-16 | `POST` | `/api/orders` | Valid order payload | `201` | `Content-Type: application/json` | `{ data: { order_id, branch_id, order_number, order_status, subtotal, tax_amount, total_amount, items } }` | Yes (`withTransaction`) | Pass |
| API-17 | `POST` | `/api/orders` | Missing/empty `items` | `400` | `Content-Type: application/json` | `{ error: 'branchId and at least one order item are required.' }` | Yes (no call) | Pass |
| API-18 | `POST` | `/api/orders` | Inactive or missing branch | `404` | `Content-Type: application/json` | `{ error: 'Selected branch does not exist or is inactive.' }` | Yes (`withTransaction`) | Pass |
| API-19 | `POST` | `/api/orders` | Unavailable menu variation | `400` | `Content-Type: application/json` | `{ error: 'Menu variation 999 is unavailable or does not exist.' }` | Yes (`withTransaction`) | Pass |
| API-20 | `PATCH` | `/api/orders/:orderId/status` | Valid status update (`COMPLETED`) | `200` | `Content-Type: application/json` | `{ message: 'Order status updated.', orderId, orderStatus }` | Yes (`executeQuery`) | Pass |
| API-21 | `PATCH` | `/api/orders/:orderId/status` | Invalid status (`UNKNOWN`) | `400` | `Content-Type: application/json` | `{ error: 'Invalid status. Allowed values: ACTIVE, COMPLETED, CANCELLED' }` | Yes (no call) | Pass |
| API-22 | `PATCH` | `/api/orders/:orderId/status` | Order not found (`affectedRows: 0`) | `404` | `Content-Type: application/json` | `{ error: 'Order not found.' }` | Yes (`executeQuery`) | Pass |
