import * as pgSchema from "./schema-pg.js";
import * as mysqlSchema from "./schema-mysql.js";

const active = /^postgres/.test(process.env.DATABASE_URL || "") ? pgSchema : mysqlSchema;

export const appSettings = active.appSettings;
export const inspectionSections = active.inspectionSections;
export const inspectionItems = active.inspectionItems;
export const inspectionShifts = active.inspectionShifts;
export const penaltyTypes = active.penaltyTypes;
export const inspectionReports = active.inspectionReports;
export const reportItems = active.reportItems;
export const reportPenalties = active.reportPenalties;

