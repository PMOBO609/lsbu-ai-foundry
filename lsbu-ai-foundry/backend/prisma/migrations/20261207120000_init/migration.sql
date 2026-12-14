-- Initial migration: creates all 11 tables for the LSBU AI Foundry system.
-- Applied with:  npx prisma migrate deploy

-- CreateTable
CREATE TABLE "departments" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'requester',
    "jobTitle" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "departmentId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "users_role_check" CHECK ("role" IN ('requester', 'engineer', 'admin'))
);

-- CreateTable
CREATE TABLE "opportunities" (
    "id" SERIAL NOT NULL,
    "reference" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "problem" TEXT NOT NULL,
    "currentProcess" TEXT NOT NULL,
    "proposedImprovement" TEXT NOT NULL,
    "expectedBenefits" TEXT NOT NULL,
    "estimatedTimeSaved" DOUBLE PRECISION,
    "priority" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "supportingInfo" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Submitted',
    "decisionNote" TEXT,
    "requesterName" TEXT NOT NULL,
    "requesterEmail" TEXT NOT NULL,
    "departmentId" INTEGER NOT NULL,
    "requesterId" INTEGER NOT NULL,
    "assigneeId" INTEGER,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "opportunities_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "opportunities_status_check" CHECK ("status" IN ('Submitted', 'Under Review', 'Awaiting Information', 'Approved', 'Rejected', 'In Progress', 'On Hold', 'Completed')),
    CONSTRAINT "opportunities_priority_check" CHECK ("priority" IN ('Low', 'Medium', 'High', 'Critical')),
    CONSTRAINT "opportunities_category_check" CHECK ("category" IN ('Artificial Intelligence', 'Process Automation', 'Digital Transformation', 'Reporting and Analytics', 'Spreadsheet Replacement', 'Workflow Improvement', 'Other')),
    CONSTRAINT "opportunities_time_saved_check" CHECK ("estimatedTimeSaved" IS NULL OR "estimatedTimeSaved" >= 0)
);

-- CreateTable
CREATE TABLE "opportunity_assessments" (
    "id" SERIAL NOT NULL,
    "opportunityId" INTEGER NOT NULL,
    "assessorId" INTEGER NOT NULL,
    "strategicAlignment" INTEGER NOT NULL,
    "expectedBenefit" INTEGER NOT NULL,
    "technicalComplexity" INTEGER NOT NULL,
    "resourceRequirements" INTEGER NOT NULL,
    "speedToValue" INTEGER NOT NULL,
    "overallScore" INTEGER NOT NULL,
    "recommendation" TEXT NOT NULL,
    "technicalNotes" TEXT,
    "comments" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "opportunity_assessments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "opportunity_assessments_scores_check" CHECK (
        "strategicAlignment" BETWEEN 1 AND 5 AND "expectedBenefit" BETWEEN 1 AND 5 AND
        "technicalComplexity" BETWEEN 1 AND 5 AND "resourceRequirements" BETWEEN 1 AND 5 AND
        "speedToValue" BETWEEN 1 AND 5 AND "overallScore" BETWEEN 0 AND 100)
);

-- CreateTable
CREATE TABLE "projects" (
    "id" SERIAL NOT NULL,
    "opportunityId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "managerId" INTEGER,
    "engineerId" INTEGER,
    "startDate" DATE,
    "targetDate" DATE,
    "progress" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'Approved',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "projects_status_check" CHECK ("status" IN ('Approved', 'Planning', 'In Progress', 'Testing', 'Completed', 'On Hold')),
    CONSTRAINT "projects_progress_check" CHECK ("progress" BETWEEN 0 AND 100)
);

-- CreateTable
CREATE TABLE "project_tasks" (
    "id" SERIAL NOT NULL,
    "projectId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'To do',
    "assigneeId" INTEGER,
    "dueDate" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "project_tasks_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "project_tasks_status_check" CHECK ("status" IN ('To do', 'In progress', 'Done'))
);

-- CreateTable
CREATE TABLE "project_milestones" (
    "id" SERIAL NOT NULL,
    "projectId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "dueDate" DATE,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_milestones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_updates" (
    "id" SERIAL NOT NULL,
    "projectId" INTEGER NOT NULL,
    "authorId" INTEGER NOT NULL,
    "message" TEXT NOT NULL,
    "progress" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_updates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "benefits" (
    "id" SERIAL NOT NULL,
    "projectId" INTEGER NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "estimatedValue" DOUBLE PRECISION NOT NULL,
    "realisedValue" DOUBLE PRECISION,
    "unit" TEXT NOT NULL,
    "measurementDate" DATE,
    "evidence" TEXT,
    "responsibleId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "benefits_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "benefits_category_check" CHECK ("category" IN ('Efficiency', 'Financial', 'Service', 'Risk Reduction', 'Data', 'Strategic')),
    CONSTRAINT "benefits_unit_check" CHECK ("unit" IN ('Hours per year', 'GBP per year', 'Percentage', 'Count')),
    CONSTRAINT "benefits_values_check" CHECK ("estimatedValue" >= 0 AND ("realisedValue" IS NULL OR "realisedValue" >= 0))
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "link" TEXT,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activity_logs" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" INTEGER,
    "details" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activity_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "departments_name_key" ON "departments"("name");
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE UNIQUE INDEX "opportunities_reference_key" ON "opportunities"("reference");
CREATE INDEX "opportunities_status_idx" ON "opportunities"("status");
CREATE INDEX "opportunities_departmentId_idx" ON "opportunities"("departmentId");
CREATE INDEX "opportunities_requesterId_idx" ON "opportunities"("requesterId");
CREATE INDEX "opportunity_assessments_opportunityId_idx" ON "opportunity_assessments"("opportunityId");
CREATE UNIQUE INDEX "projects_opportunityId_key" ON "projects"("opportunityId");
CREATE INDEX "project_tasks_projectId_idx" ON "project_tasks"("projectId");
CREATE INDEX "project_milestones_projectId_idx" ON "project_milestones"("projectId");
CREATE INDEX "project_updates_projectId_idx" ON "project_updates"("projectId");
CREATE INDEX "benefits_projectId_idx" ON "benefits"("projectId");
CREATE INDEX "notifications_userId_isRead_idx" ON "notifications"("userId", "isRead");
CREATE INDEX "activity_logs_entityType_entityId_idx" ON "activity_logs"("entityType", "entityId");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "opportunity_assessments" ADD CONSTRAINT "opportunity_assessments_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "opportunity_assessments" ADD CONSTRAINT "opportunity_assessments_assessorId_fkey" FOREIGN KEY ("assessorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "projects" ADD CONSTRAINT "projects_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "projects" ADD CONSTRAINT "projects_managerId_fkey" FOREIGN KEY ("managerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "projects" ADD CONSTRAINT "projects_engineerId_fkey" FOREIGN KEY ("engineerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "project_tasks" ADD CONSTRAINT "project_tasks_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "project_tasks" ADD CONSTRAINT "project_tasks_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "project_milestones" ADD CONSTRAINT "project_milestones_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "project_updates" ADD CONSTRAINT "project_updates_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "project_updates" ADD CONSTRAINT "project_updates_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "benefits" ADD CONSTRAINT "benefits_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "benefits" ADD CONSTRAINT "benefits_responsibleId_fkey" FOREIGN KEY ("responsibleId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
