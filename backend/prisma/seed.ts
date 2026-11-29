import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const permissionDefinitions = [
  ["dashboard.read", "View executive dashboard"],

  ["orders.read", "View orders"],
  ["orders.create", "Create orders"],
  ["orders.update", "Update orders"],

  ["inventory.read", "View inventory"],
  ["inventory.update", "Manage inventory"],

  ["production.read", "View production"],
  ["production.update", "Manage production stages"],

  ["stores.read", "View online stores"],
  ["stores.manage", "Manage online stores"],

  ["employees.read", "View employees"],
  ["employees.manage", "Manage employees"],

  ["finance.read", "View financial information"],
  ["finance.update", "Manage financial records"],

  ["notifications.read", "View notifications"],
  ["notifications.update", "Manage notifications"],

  ["audit.read", "View activity logs"],
] as const;

const roleDefinitions: Record<string, string[]> = {
  EXECUTIVE_MANAGER: permissionDefinitions.map(([key]) => key),

  OPERATIONS_MANAGER: [
    "dashboard.read",
    "orders.read",
    "orders.update",
    "inventory.read",
    "production.read",
    "production.update",
    "stores.read",
    "employees.read",
    "notifications.read",
    "notifications.update",
    "audit.read",
    "finance.read",
  ],

  STORE_MANAGER: [
    "dashboard.read",
    "stores.read",
    "stores.manage",
    "orders.read",
    "orders.create",
    "orders.update",
  ],

  PRODUCTION_STAFF: ["orders.read", "production.read", "production.update"],

  WAREHOUSE_STAFF: ["orders.read", "inventory.read", "inventory.update"],

  SHIPPING_STAFF: ["orders.read", "orders.update", "inventory.read"],

  ACCOUNTANT: [
    "dashboard.read",
    "orders.read",
    "finance.read",
    "finance.update",
  ],

  SALES_STAFF: [
    "dashboard.read",
    "orders.read",
    "orders.create",
    "stores.read",
  ],
};

async function main() {
  console.log("Starting database seeding...");

  // 1. Organization
  const organization = await prisma.organization.upsert({
    where: {
      id: "00000000-0000-4000-8000-000000000001",
    },
    update: {},
    create: {
      id: "00000000-0000-4000-8000-000000000001",
      name: "Active Online",
    },
  });

  // 2. Departments
  const departmentNames = [
    "Management",
    "E-Commerce",
    "Production",
    "Warehouse",
    "Shipping",
    "Finance",
    "Sales",
  ];

  const departments = new Map<string, string>();

  for (const name of departmentNames) {
    const department = await prisma.department.upsert({
      where: {
        organizationId_name: {
          organizationId: organization.id,
          name,
        },
      },
      update: {},
      create: {
        organizationId: organization.id,
        name,
      },
    });

    departments.set(name, department.id);
  }

  // 3. Permissions
  const permissions = new Map<string, string>();

  for (const [key, description] of permissionDefinitions) {
    const permission = await prisma.permission.upsert({
      where: { key },
      update: { description },
      create: { key, description },
    });

    permissions.set(key, permission.id);
  }

  // 4. Roles and their permissions
  const roles = new Map<string, string>();

  for (const [roleName, permissionKeys] of Object.entries(roleDefinitions)) {
    const role = await prisma.role.upsert({
      where: {
        organizationId_name: {
          organizationId: organization.id,
          name: roleName,
        },
      },
      update: {},
      create: {
        organizationId: organization.id,
        name: roleName,
      },
    });

    roles.set(roleName, role.id);

    await prisma.rolePermission.deleteMany({
      where: { roleId: role.id },
    });

    await prisma.rolePermission.createMany({
      data: permissionKeys.map((key) => ({
        roleId: role.id,
        permissionId: permissions.get(key)!,
      })),
    });
  }

  // 5. Demo employees
  const demoEmployees = [
    {
      name: "Executive Manager",
      email: "executive@activeonline.demo",
      password: "Demo123!",
      role: "EXECUTIVE_MANAGER",
      department: "Management",
    },
    {
      name: "Operations Manager",
      email: "operations@activeonline.demo",
      password: "Demo123!",
      role: "OPERATIONS_MANAGER",
      department: "Management",
    },
    {
      name: "Store Manager",
      email: "store@activeonline.demo",
      password: "Demo123!",
      role: "STORE_MANAGER",
      department: "E-Commerce",
    },
    {
      name: "Production Employee",
      email: "production@activeonline.demo",
      password: "Demo123!",
      role: "PRODUCTION_STAFF",
      department: "Production",
    },
    {
      name: "Warehouse Employee",
      email: "warehouse@activeonline.demo",
      password: "Demo123!",
      role: "WAREHOUSE_STAFF",
      department: "Warehouse",
    },
    {
      name: "Shipping Employee",
      email: "shipping@activeonline.demo",
      password: "Demo123!",
      role: "SHIPPING_STAFF",
      department: "Shipping",
    },
    {
      name: "Accountant",
      email: "accountant@activeonline.demo",
      password: "Demo123!",
      role: "ACCOUNTANT",
      department: "Finance",
    },
    {
      name: "Sales Employee",
      email: "sales@activeonline.demo",
      password: "Demo123!",
      role: "SALES_STAFF",
      department: "Sales",
    },
  ];

  for (const employee of demoEmployees) {
    const passwordHash = await bcrypt.hash(employee.password, 12);

    await prisma.user.upsert({
      where: {
        organizationId_email: {
          organizationId: organization.id,
          email: employee.email,
        },
      },
      update: {
        roleId: roles.get(employee.role)!,
        departmentId: departments.get(employee.department)!,
        passwordHash,
      },
      create: {
        organizationId: organization.id,
        name: employee.name,
        email: employee.email,
        passwordHash,
        roleId: roles.get(employee.role)!,
        departmentId: departments.get(employee.department)!,
      },
    });
  }

  console.log("Database seeding completed successfully.");
  console.log(`Organization: ${organization.name}`);
  console.log(`Employees created/updated: ${demoEmployees.length}`);
}

main()
  .catch((error) => {
    console.error("Seeding failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
