-- Seed standard SRS road & public-space problem categories (FR4, FR8, FR18, FR19)
INSERT INTO categories (category_id, category_name, description) VALUES
  ('cat_pothole', 'Pothole & Road Damage', 'Damaged road surface, deep potholes, or asphalt collapse'),
  ('cat_waterlogging', 'Waterlogging', 'Standing water on roads caused by rainfall or blocked drainage'),
  ('cat_hazard', 'Accident-Prone Hazard', 'Road obstacles, broken dividers, blind turns, or uncovered manholes'),
  ('cat_streetlight', 'Streetlight Failure', 'Non-functional streetlights creating nighttime visibility hazards')
ON CONFLICT (category_id) DO NOTHING;
