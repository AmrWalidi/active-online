# Active Online

Active Online is a centralized e-commerce operations management system designed to help a business manage orders, products, inventory, production workflows, employees, and multiple marketplace stores from one application.

The project is built with a React + TypeScript frontend, an Express + TypeScript backend, and PostgreSQL managed through Prisma.

> **Project status:** This README describes the functionality and architecture established in the current project. Marketplace connectivity is still evolving: the project includes marketplace store records and a Trendyol webhook/order-import foundation, but a complete production-ready, two-way integration with every marketplace (including Hepsiburada, Shopify, Amazon, and Ozon) should not be assumed to be implemented yet.

---

## Contents

- [Project goals](#project-goals)
- [Technology stack](#technology-stack)
- [How the application works](#how-the-application-works)
- [Main modules](#main-modules)
- [Architecture](#architecture)
- [Authentication and authorization](#authentication-and-authorization)
- [Marketplace integration model](#marketplace-integration-model)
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

A store represents a sales channel or marketplace store connected to an organization.

Store records can contain information such as:

- Store name.
- Marketplace/platform.
- External store identifier.
- Store status.
- Last synchronization information.

The store module provides the foundation for connecting external marketplace seller accounts. API credentials should be handled securely by the backend and must never be exposed to the browser.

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

Products are associated with a store, so a product record belongs to one store in the current design.

Products can include information such as:

- Name and description.
- Category.
- Store association.
- Active or blocked state, where supported by the current schema.
- Variants with SKU, size, and color information.

The product management interface supports product filtering and management. Variant information is also used by inventory and order operations.

**Local product blocking is not automatically the same as deactivating a marketplace listing.** A marketplace listing must be changed through that marketplace's API, where the relevant operation is supported.

### Inventory and warehouses

Inventory is tracked by product variant and warehouse.

The inventory workflow supports operations such as:

- Viewing available and reserved quantities.
- Receiving stock into a warehouse.
- Tracking low-stock thresholds.
- Associating stock with the relevant product variant.

Inventory availability should be checked when processing orders to avoid accepting more stock than is available.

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

The long-term integration design separates internal business logic from marketplace-specific API logic.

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

Each marketplace seller account should have its own connection record. A connection identifies the platform and seller account and stores the credentials or tokens required by that platform.

Credentials must be encrypted at rest and must only be accessible to trusted backend code.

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

### Incoming synchronization

Incoming data can arrive through webhooks or scheduled API polling:

1. Receive an external event or retrieve external records.
2. Verify the source and validate the payload.
3. Identify the organization and connected store.
4. Map external identifiers to internal records.
5. Check for duplicate events or orders.
6. Convert external data into the application's internal model.
7. Save the data and record the synchronization result.

### Outgoing synchronization

When an employee changes data in Active Online:

1. Save the internal change.
2. Create a synchronization task.
3. Resolve the relevant store connection and external mapping.
4. Convert the internal data into the marketplace's request format.
5. Send the API request.
6. Process the marketplace response.
7. Record success or failure and retry eligible failures.

Background jobs, retries, idempotency, rate-limit handling, and periodic reconciliation are important for reliable synchronization.

**Current implementation note:** The project has a Trendyol webhook/order-import foundation and marketplace-related store/order structures. Verify the current source code and marketplace credentials before treating any specific outgoing operation or second-marketplace connector as implemented.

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

When implementing marketplace stock synchronization, the integration layer should:

- Identify the correct external listing and variant.
- Calculate the quantity that should be published.
- Respect marketplace-specific stock rules.
- Send the update through the relevant connector.
- Track whether the marketplace accepted the update.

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

The backend is known to use `DATABASE_URL` for Prisma and `MARKETPLACE_WEBHOOK_SECRET` in the Trendyol webhook flow. Other variable names depend on the current implementation.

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
- A user without the required permission receives `403`.
- Unauthenticated requests receive `401`.
- Duplicate marketplace order events do not create duplicate orders.
- Invalid product or order input is rejected.
- Inventory cannot be reduced below allowed availability.
- Employees can update only production stages assigned to them, unless they have management permissions.
- Failed marketplace requests are logged and can be retried safely.
- A failed external synchronization does not silently appear as successful.
- Frontend build and backend TypeScript checks pass.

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

The following are natural next steps for the platform. Their presence in this list does not mean they are already implemented:

- Complete seller-account connection and credential management.
- Reusable marketplace connector interface and connector factory.
- External mappings for products, variants, orders, and listings.
- Hepsiburada connector.
- Full outgoing product, price, and stock synchronization.
- Marketplace listing activation/deactivation where supported.
- Background synchronization queue and retry policies.
- Periodic reconciliation between local and marketplace data.
- Synchronization monitoring and error-resolution interface.
- Automated tests for marketplace adapters and webhook processing.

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
