/** What catalog-service asks before it deletes a category (ADM-07). */
export interface CategoryUseStore {
  /** By the category that complaints have now, whatever their status and moderation. */
  hasComplaints(categoryId: string): Promise<boolean>;
}
