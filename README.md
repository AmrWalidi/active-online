# Active Online

Active Online is a centralized e-commerce operations management system designed to help a business manage orders, products, inventory, production workflows, employees, and multiple marketplace stores from one application.

The project is built with a React + TypeScript frontend, an Express + TypeScript backend, and PostgreSQL managed through Prisma.

> **Project status:** Active Online includes a working marketplace integration framework and a Trendyol connector with mock-mode workflows for order import, product synchronization, stock import, stock synchronization, and synchronization-job tracking. Automatic Trendyol stock publishing is also connected to central inventory operations and has been verified in mock mode. Live behavior must still be validated with the company's real seller credentials. Other marketplace platforms are represented in the store model; do not assume their connectors are implemented.

---

## Contents

- [Project goals](#project-goals)
- [Technology stack](#technology-stack)
- [How the application works](#how-the-application-works)
- [Main modules](#main-modules)
- [Architecture](#architecture)
- [Authentication and authorization](#authentication-and-authorization)
> - [Marketplace integration model](#marketplace-integration-model)
- [Synchronization jobs and reliability](#synchronization-jobs-and-reliability)
- [Order and production lifecycle](#order-and-production-lifecycle)
- [Inventory and product management](#inventory-and-product-management)
- [Notifications and activity tracking](#notifications-and-activity-tracking)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Environment configuration](#environment-configuration)
- [Database workflow](#database-workflow)
- [Testing and verification](#testing-and-verification)
- [Security considerations](#security-considerations)
- [Planned improvements](#planned-improvements)

---

## Project goals

The application aims to provide one operational workspace for a business that sells through multiple channels.

Instead of managing each marketplace, order, warehouse, and production task separately, authorized employees can use Active Online to:

1. Manage connected marketplace stores.
2. View and process incoming orders.
3. Manage products and product variants.
4. Track inventory across warehouses.
5. Coordinate production stages and assigned employees.
6. Monitor revenue, costs, profit, and operational performance.
7. Receive notifications about important events.
8. Control access according to employee roles and permissions.

The system is designed around organizations. Each organization's users and business records are scoped to that organization.

## Technology stack

| Area | Technology |
|---|---|
| Frontend | React, TypeScript |
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL |
| ORM | Prisma |
| Validation | Zod |
| Frontend tooling | Vite |
| Frontend icons | Lucide React |

Check the `package.json` files in the frontend and backend directories for the exact installed versions and available scripts.

## How the application works

At a high level, the application has three parts:

```text
Employee
   |
   v
React + TypeScript frontend
   |
   | HTTP requests
   v
Express + TypeScript API
   |
   | Prisma ORM
   v
PostgreSQL database
```

### 1. Frontend

The frontend provides the dashboard and management pages. It sends requests to the backend through service modules and displays the returned data.

Examples of frontend areas include:

- Dashboard
- Orders
- Integrations and stores
- Products and inventory
- Production
- Employees
- Notifications

The frontend uses the authenticated user's permissions to determine which pages and actions should be available.

### 2. Backend

The backend exposes REST API endpoints. Routes connect incoming requests to middleware and controllers.

A typical request follows this flow:

```text
HTTP request
    |
    v
Route
    |
    v
Authentication middleware
    |
    v
Permission / access middleware
    |
    v
Request validation
    |
    v
Controller
    |
    v
Prisma query or business service
    |
    v
JSON response
```

Controllers handle HTTP concerns, while Prisma performs database operations. Errors are passed to the application's error-handling middleware.

### 3. Database

PostgreSQL stores the application's organizations, users, roles, permissions, stores, products, variants, orders, production stages, inventory, notifications, and activity records.

Prisma defines the database models and relations in the Prisma schema.

---

## Main modules

### Dashboard

The dashboard provides an overview of operational and financial activity. Depending on the available data and permissions, it can show information such as:

- Total orders and order statuses.
- Revenue, costs, and profit.
- Low-stock products.
- Notifications and operational alerts.
- Store and employee performance indicators.

Dashboard figures are calculated from the records stored in the application.

### Users, roles, and permissions

Users belong to an organization and have a role. Roles are associated with permissions.

Examples of permission keys used by the application include:

- `stores.manage`
- `orders.read`
- `orders.create`
- `production.read`
- `production.update`
- `employees.read`

The backend enforces permissions. Hiding a button in the frontend is not a substitute for backend authorization.

### Stores and integrations

A store represents a sales channel or marketplace seller account connected to an organization. The data model supports multiple seller accounts, including multiple accounts on the same marketplace.

Store records can contain:

- Store name and marketplace/platform.
- External seller/store identifier.
- Connection status (for example, pending, active, or inactive).
- Last synchronization information.
- Associated marketplace credentials, listings, and synchronization jobs.

Marketplace credentials are stored through the backend credential model and encrypted before persistence. Credentials must never be exposed to the browser or returned in API responses.

### Orders

Orders can be created internally or imported from a marketplace.

The order model distinguishes the order's source, such as a manual order or a marketplace order. External identifiers help associate imported orders with their original marketplace records and prevent duplicate imports.

Order processing can involve:

- Customer and order information.
- Order items and product variants.
- Order status.
- Financial values and costs.
- Production stages.
- Inventory operations.

Marketplace order imports should be idempotent: receiving the same external order more than once must not create duplicate local orders.

### Products and variants

Products are associated with a store in the current product model. The application uses a central product catalog as the internal source of product and variant information, while marketplace listings map those records to external marketplace products.

Products can include:

- Name, description, category, and store association.
- Active and blocked state, including block reason and related audit information where supported.
- Variants with SKU, barcode, size, color, and inventory relationships.
- Marketplace listings and listing variants that map internal variants to external marketplace identifiers.

The product interface supports filtering and bulk block/unblock workflows. **Local product blocking is not automatically the same as deactivating an external marketplace listing.** External listing status changes must use a connector operation supported by that marketplace.

### Inventory and warehouses

Inventory is tracked by product variant and warehouse. The application distinguishes available quantity from reserved quantity; available stock is calculated across the variant's warehouse inventory and excludes reserved units.

The inventory workflow supports:

- Receiving stock (inbound).
- Reserving stock for an order.
- Releasing a reservation.
- Shipping reserved stock.
- Viewing available and reserved quantities.
- Configuring and monitoring low-stock thresholds.

Inventory operations are committed to the central database first. For eligible quantity-changing operations, the application then triggers automatic Trendyol stock publishing for active Trendyol listings. Shipment reduces reserved stock but does not change available stock, so it does not trigger an available-quantity update.

### Production

Production is represented as a sequence of stages. The workflow currently includes:

1. `RECEIVED`
2. `INVENTORY_VERIFICATION`
3. `PRODUCTION`
4. `PRINTING_PREPARATION`
5. `QUALITY_CONTROL`
6. `PACKAGING`
7. `SHIPPING`
8. `DELIVERED`

Stages can be assigned to employees. Employees with the appropriate access can update stages assigned to them, while production managers have broader management capabilities.

The backend checks stage assignment and permissions rather than relying only on frontend controls.

### Finance

Order financial information can include revenue and costs. The application can calculate profit and profit margin from the recorded values.

For example:

```text
Revenue:       500
Costs:         290
Profit:        210
Profit margin: 42%
```

These values are illustrative test data, not fixed application values.

### Notifications

The notification module informs employees about operational events. Examples tested in the project include:

- Low stock.
- Delayed orders.
- Delayed production tasks.
- Negative-profit orders.

Notifications can be assigned to users and can have read/unread state.

### Activity tracking

Activity records provide an audit trail for important operations. They help identify which user performed an action and when it happened. The exact actions recorded depend on the controllers and services that write activity-log entries.

---

## Architecture

The application follows a modular frontend/backend structure.

### Backend responsibilities

- Authenticate users.
- Enforce organization boundaries.
- Check role permissions and resource-level access.
- Validate incoming data.
- Execute business logic.
- Read and write database records through Prisma.
- Receive marketplace events where integrations are configured.
- Return consistent API responses.

### Frontend responsibilities

- Display data and management interfaces.
- Collect user input.
- Call backend service functions.
- Display loading, success, and error states.
- Show pages and actions according to user permissions.

### Organization isolation

Most organization-owned database queries must include the authenticated user's `organizationId`.

For example:

```typescript
const products = await prisma.product.findMany({
  where: {
    organizationId: req.user.organizationId,
  },
});
```

This prevents a user from accessing another organization's records simply by changing an identifier in a request.

Resource-specific checks are also necessary for records such as production orders and assigned stages.

---

## Authentication and authorization

Authentication establishes the identity of the current user. Authorization determines what that user is allowed to do.

The backend uses authentication middleware to populate `req.user`. Permission middleware then checks whether the user's role has the required permission.

A generic permission middleware can be used by routes:

```typescript
requirePermission("orders.read")
```

Some operations need more than a role permission. Production access, for example, can also depend on whether a stage or order is assigned to the current employee.

Typical response meanings:

| HTTP status | Meaning |
|---|---|
| `200` | Request succeeded |
| `201` | Resource created |
| `400` | Invalid request |
| `401` | Authentication required |
| `403` | Authenticated, but not authorized |
| `404` | Resource not found |
| `500` | Unexpected server error |

---

## Marketplace integration model

The integration architecture separates internal business logic from marketplace-specific API logic through a connector interface and connector factory. The current implementation includes a real Trendyol connector and a mock Trendyol connector for development and controlled testing.

```text
Active Online modules
        |
        v
Generic integration services
        |
        +-------------------+
        |                   |
        v                   v
Trendyol connector     Hepsiburada connector
        |                   |
        v                   v
Trendyol API           Hepsiburada API
```

### Connections

Each marketplace seller account has its own store connection. Multiple accounts for the same platform are supported. A connection identifies the organization, platform, and external seller account.

Marketplace credentials are stored in the backend and encrypted at rest. Credential encryption has been tested for randomized encryption output and tamper detection. Secrets must only be accessible to trusted backend code.

### External entity mapping

Internal IDs are not assumed to match marketplace IDs. Mapping records associate local entities with their external counterparts.

For example:

```text
Internal product ID:  local-product-123
    |
    +-- Trendyol listing ID: external-789
    |
    +-- Hepsiburada listing ID: external-987
```

Mappings may be needed for products, variants, orders, and listings. A local product may have different external identifiers on different marketplaces.

### Implemented Trendyol workflows

The Trendyol integration currently includes these application workflows:

- Import marketplace orders into Active Online, with external identifiers and duplicate protection.
- Synchronize marketplace products into the local catalog/listing model.
- Import stock information from Trendyol.
- Publish central available stock to eligible Trendyol listing variants.
- Receive Trendyol order webhook events when webhook authentication is configured.
- Track integration operations through synchronization jobs.

The real connector and mock connector are separate. Mock mode allows the workflows to be exercised without real seller credentials. A successful mock test does not prove that the live seller account, API permissions, or current Trendyol endpoints are working.

### Incoming synchronization

Incoming data can arrive through webhooks or API requests:

1. Receive an external event or retrieve external records.
2. Verify the source and validate the payload.
3. Identify the organization and connected store.
4. Map external identifiers and SKUs/barcodes to internal records.
5. Check for duplicate events or orders.
6. Convert external data into the application's internal model.
7. Save the data and record the synchronization result.

### Outgoing synchronization

For central stock publishing:

1. Commit the inventory operation in Active Online.
2. Find active Trendyol stores and active listings mapped to the changed variant.
3. Calculate the variant's available quantity across warehouses.
4. Submit the quantity through the appropriate Trendyol connector.
5. Record the result in a synchronization job.
6. For asynchronous marketplace batches, poll the batch status and update the listing-variant quantity after successful confirmation.

An external synchronization failure does not roll back an already committed central inventory operation. The failure is recorded for investigation. Do not assume every failed automatic job is automatically retried unless a retry mechanism is explicitly configured.

---

## Synchronization jobs and reliability

Marketplace operations are represented by `SyncJob` records. A job records its store, operation, status, request payload/result, counters, attempt limits, timestamps, and last error.

Supported operation types in the current data model include:

- `IMPORT_ORDERS`
- `SYNC_PRODUCTS`
- `SYNC_STOCK`
- `SYNC_PRICES`
- `PUBLISH_PRODUCT`
- `UPDATE_LISTING_STATUS`
- `UPDATE_ORDER_STATUS`
- `FULL_SYNC`

Job statuses include `PENDING`, `RUNNING`, `SUCCESS`, and `FAILED`. Retry handling is available for eligible failed jobs subject to the configured attempt limit. Stock batch status polling is used to confirm asynchronous stock updates before the local marketplace-listing quantity is treated as updated.

Synchronization jobs provide operational traceability; they do not by themselves guarantee durable queue processing, automatic retry of every failure, or production-grade reconciliation.

---

## Order and production lifecycle

A typical marketplace order lifecycle is:

```text
Marketplace order created
          |
          v
Webhook or scheduled import
          |
          v
Validate and identify external order
          |
          v
Check for duplicate import
          |
          v
Save as internal order
          |
          v
Inventory verification
          |
          v
Production stages
          |
          v
Packaging and shipping
          |
          v
Delivered
```

The internal production workflow and the marketplace's order status are related but are not necessarily identical. A connector must translate between the two status systems and only send status changes supported by the marketplace.

---

## Inventory and product management

The current product model associates each product with one store. Product variants carry details such as SKU, size, and color.

Inventory is associated with variants and warehouses, allowing the application to calculate stock availability.

The current automatic Trendyol stock workflow is triggered after eligible central inventory operations:

| Inventory operation | Available quantity | Automatic Trendyol stock publish |
|---|---|---|
| Inbound | Increases | Yes |
| Reservation | Decreases | Yes |
| Release | Increases | Yes |
| Shipment | Unchanged (reserved quantity decreases) | No |

The service targets active Trendyol stores and active listings mapped to the changed variant. It calculates available stock across warehouses and records the publishing result in a `SYNC_STOCK` job. Mock-mode tests have verified inbound, reservation, release, and shipment behavior.

For manual full-store synchronization, the manual stock-sync workflow remains useful for initial synchronization, reconciliation, and recovery. Automatic inventory-triggered publishing handles routine changes to an individual variant. Stock import is a separate inbound workflow from Trendyol to Active Online.

Do not assume that a local `isBlocked` flag automatically blocks sales on an external marketplace. Local order validation and marketplace listing availability should be modelled as separate concerns.

---

## Notifications and activity tracking

Notifications are used for actionable operational events. Activity logs provide a history of important user actions.

For reliable operations, marketplace synchronization should also have dedicated records containing:

- Store and marketplace.
- Entity type and internal entity ID.
- Operation name.
- Pending, successful, or failed status.
- Attempt count.
- Error details.
- Created and completed timestamps.

This makes failed updates visible and supports safe retries.

---

## Project structure

The repository is organized into separate frontend and backend applications. The exact file names may evolve as modules are developed.

A conceptual structure is:

```text
active-online/
├── backend/
│   ├── prisma/
│   │   └── schema.prisma
│   └── src/
│       ├── config/
│       ├── middleware/
│       ├── modules/
│       │   ├── auth/
│       │   ├── orders/
│       │   ├── products/
│       │   ├── inventory/
│       │   ├── production/
│       │   ├── employees/
│       │   ├── notifications/
│       │   └── integrations/
│       └── ...
│
├── frontend/
│   └── src/
│       ├── components/
│       ├── pages/
│       ├── services/
│       ├── types/
│       └── ...
│
└── README.md
```

Use the actual repository tree as the source of truth if directories differ from this illustrative structure.

---

## Getting started

### Prerequisites

Install the following before running the application:

- Node.js (use a version compatible with the project's dependencies).
- npm.
- PostgreSQL.
- Git.

### 1. Clone the repository

```bash
git clone <repository-url>
cd active-online
```

### 2. Configure the backend

```bash
cd backend
npm install
```

Create a backend `.env` file and configure the database connection and other required secrets. See [Environment configuration](#environment-configuration).

### 3. Generate the Prisma client and prepare the database

```bash
npx prisma generate
npx prisma migrate dev
```

If the project uses a seed script, run it using the seed command configured in `backend/package.json` or the Prisma configuration. Do not assume a seed command name without checking the project scripts.

### 4. Start the backend

Use the development script defined in `backend/package.json`. A common setup is:

```bash
npm run dev
```

### 5. Configure and start the frontend

Open another terminal:

```bash
cd frontend
npm install
```

Configure the frontend API base URL using the environment variable expected by the frontend code, then run the development script defined in `frontend/package.json`. A common Vite setup is:

```bash
npm run dev
```

The exact scripts and environment variable names should be confirmed from the two `package.json` files and the API configuration in the source code.

---

## Environment configuration

Do not commit `.env` files or real credentials to version control.

The backend uses `DATABASE_URL` for Prisma and `MARKETPLACE_WEBHOOK_SECRET` in the Trendyol webhook flow. Marketplace mock-mode behavior is controlled by `MARKETPLACE_MOCK_MODE`; keep mock mode enabled for development/demo testing when real seller credentials are not configured. The application rejects mock marketplace mode when `NODE_ENV=production`.

Other credential/configuration variable names depend on the current implementation. Prefer the application's secure credential-management flow for seller credentials rather than placing secrets in source code or frontend configuration.

Example placeholders:

```env
# Backend
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/active_online"
MARKETPLACE_WEBHOOK_SECRET="replace-with-a-secure-secret"

# Add the authentication/JWT and marketplace credential variables
# required by the current backend implementation.
```

The frontend may need an API base URL, depending on how its API service is configured. Check the frontend source before choosing the variable name.

For production, use a secret manager or protected deployment environment variables. Never place marketplace API secrets in frontend environment variables.

---

## Database workflow

Prisma schema changes should be managed through migrations.

Typical development workflow:

```bash
# After editing schema.prisma
npx prisma migrate dev --name describe_the_change

# Regenerate Prisma Client if needed
npx prisma generate

# Open Prisma Studio
npx prisma studio
```

Run Prisma commands from the backend directory where the Prisma schema and project configuration are located.

For production deployments, use the migration deployment command configured for the project rather than running development migrations against the production database.

---

## Testing and verification

Before considering a feature complete, verify both successful and failure scenarios.

Suggested checks:

- A user cannot read another organization's records.
- A user without the required permission receives `403`; unauthenticated requests receive `401`.
- Duplicate marketplace order events do not create duplicate orders.
- Product synchronization maps external products/variants to the intended internal records.
- Inventory cannot be reduced below allowed availability.
- Inbound, reservation, release, and shipment produce the expected available/reserved quantities.
- Inbound, reservation, and release trigger the expected automatic Trendyol stock job; shipment does not.
- Mock stock publishing updates the mapped marketplace listing variant quantity.
- Asynchronous stock batch status is checked before confirming the marketplace listing quantity.
- Failed marketplace requests are visible as failed jobs and do not silently appear successful.
- Retry attempts respect the job's configured attempt limit.
- Frontend build and backend TypeScript checks pass.

**Verification status:** The automatic Trendyol inventory-triggered stock workflow has passed mock-mode tests for inbound, reservation, release, and shipment. Live Trendyol authentication and synchronization still require validation with the company's seller account.

Use the test scripts and lint/build commands defined in the project's `package.json` files.

---

## Security considerations

- Hash user passwords; never store plaintext passwords.
- Keep API credentials and tokens on the backend.
- Encrypt marketplace credentials at rest.
- Never return secrets in API responses or application logs.
- Validate request bodies, query parameters, and route parameters.
- Enforce organization scoping in database queries.
- Enforce permissions in backend middleware/controllers.
- Verify marketplace webhook authenticity using the platform's documented method.
- Make webhook processing idempotent.
- Use HTTPS in production.
- Keep `.env` files out of Git and maintain a safe `.gitignore`.
- Avoid logging customer personal data or credentials unnecessarily.

---

## Planned improvements

The following are remaining or future improvements. Their presence in this list does not mean they are already implemented:

- Validate the real Trendyol seller credentials, permissions, environment, and API endpoint compatibility.
- Complete end-to-end live tests for order import, product synchronization, stock import, and stock publishing.
- Confirm the current Trendyol API versions used by each real connector endpoint.
- Expand marketplace connectors for Hepsiburada, Shopify, Amazon, and Ozon.
- Implement or enable additional outgoing operations (such as price updates, product publishing, and listing status changes) for platforms whose APIs and connector capabilities support them.
- Strengthen durable background processing, concurrency control, automatic retry policies, and periodic reconciliation.
- Improve synchronization monitoring and error-resolution tooling.
- Add broader automated integration tests and production deployment/monitoring configuration.

---

## Contributing

When adding a feature:

1. Keep business logic in the backend independent of marketplace-specific code.
2. Validate external and user-provided data.
3. Preserve organization-level data isolation.
4. Enforce authorization on the backend.
5. Add or update Prisma migrations when the data model changes.
6. Handle errors and record important operational events.
7. Test both successful and failure paths.
8. Update this README when setup instructions, architecture, or implemented functionality changes.

---

## License

Add the project's license and ownership information here before distributing the repository.
