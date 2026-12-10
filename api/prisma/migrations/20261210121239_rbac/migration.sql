/*
  Warnings:

  - You are about to drop the column `role` on the `User` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "User" DROP COLUMN "role",
ADD COLUMN     "roleName" TEXT NOT NULL DEFAULT 'CLIENT';

-- DropEnum
DROP TYPE "Role";

-- CreateTable
CREATE TABLE "Role" (
    "name" TEXT NOT NULL,
    "description" TEXT,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("name")
);

-- CreateTable
CREATE TABLE "Permission" (
    "key" TEXT NOT NULL,
    "description" TEXT,

    CONSTRAINT "Permission_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "RolePermission" (
    "roleName" TEXT NOT NULL,
    "permissionKey" TEXT NOT NULL,

    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("roleName","permissionKey")
);

-- Seed: default roles
INSERT INTO "Role" ("name", "description") VALUES
    ('CLIENT', 'Books and manages their own appointments'),
    ('STAFF',  'Manages bookings and their own availability'),
    ('ADMIN',  'Full access');

-- Seed: permissions
INSERT INTO "Permission" ("key", "description") VALUES
    ('booking:create',      'Create a booking'),
    ('booking:read:own',    'View own bookings'),
    ('booking:cancel:own',  'Cancel own bookings'),
    ('booking:read:any',    'View any booking'),
    ('booking:cancel:any',  'Cancel any booking'),
    ('availability:manage', 'Manage availability'),
    ('service:manage',      'Create, edit and remove services'),
    ('user:manage',         'Manage users'),
    ('role:manage',         'Manage roles and their permissions');

-- Seed: role permissions
INSERT INTO "RolePermission" ("roleName", "permissionKey") VALUES
    ('CLIENT', 'booking:create'),
    ('CLIENT', 'booking:read:own'),
    ('CLIENT', 'booking:cancel:own'),
    ('STAFF',  'booking:create'),
    ('STAFF',  'booking:read:own'),
    ('STAFF',  'booking:cancel:own'),
    ('STAFF',  'booking:read:any'),
    ('STAFF',  'booking:cancel:any'),
    ('STAFF',  'availability:manage');

-- ADMIN gets every permission
INSERT INTO "RolePermission" ("roleName", "permissionKey")
SELECT 'ADMIN', "key" FROM "Permission";

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_roleName_fkey" FOREIGN KEY ("roleName") REFERENCES "Role"("name") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_permissionKey_fkey" FOREIGN KEY ("permissionKey") REFERENCES "Permission"("key") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_roleName_fkey" FOREIGN KEY ("roleName") REFERENCES "Role"("name") ON DELETE RESTRICT ON UPDATE CASCADE;
