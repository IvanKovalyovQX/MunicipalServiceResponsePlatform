/** A unit as the admin panel gets it, in a list and after a change. */
export const ADMIN_UNIT = {
  columns: `u.id, u.district_id AS "districtId", d.name AS "districtName",
    d.active AS "districtActive", u.department_id AS "departmentId",
    u.overdue_threshold_percent AS "overdueThresholdPercent"`,
  from: `unit u JOIN department p ON p.id = u.department_id
    JOIN district d ON d.id = u.district_id`,
} as const;
