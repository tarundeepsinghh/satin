// Measurement fields shown on the customer's measurement form and in the admin order view.
// Order matters: it follows the measuring sequence in the tutorial video.

export interface MeasurementField {
  key: string;
  label: string;
  hint: string;
  group: 'Upper body' | 'Sleeves' | 'Lengths' | 'Lower body';
  required?: boolean;
}

export const MEASUREMENT_FIELDS: MeasurementField[] = [
  { key: 'bust', label: 'Bust', hint: 'Around the fullest part of the bust, tape level at the back.', group: 'Upper body', required: true },
  { key: 'underBust', label: 'Under bust', hint: 'Directly under the bust, snug but not tight.', group: 'Upper body' },
  { key: 'waist', label: 'Waist', hint: 'Around the natural waist, the narrowest part.', group: 'Upper body', required: true },
  { key: 'hip', label: 'Hip', hint: 'Around the fullest part of the hips.', group: 'Upper body', required: true },
  { key: 'shoulder', label: 'Shoulder width', hint: 'From one shoulder tip to the other across the back.', group: 'Upper body', required: true },
  { key: 'neckFront', label: 'Front neck depth', hint: 'From the shoulder line down to where you want the front neckline.', group: 'Upper body' },
  { key: 'neckBack', label: 'Back neck depth', hint: 'From the shoulder line down to where you want the back neckline.', group: 'Upper body' },
  { key: 'armhole', label: 'Armhole', hint: 'Around the arm where it meets the shoulder.', group: 'Sleeves', required: true },
  { key: 'upperArm', label: 'Upper arm (biceps)', hint: 'Around the fullest part of the upper arm.', group: 'Sleeves' },
  { key: 'sleeveLength', label: 'Sleeve length', hint: 'From the shoulder tip to where the sleeve should end.', group: 'Sleeves' },
  { key: 'wrist', label: 'Wrist / sleeve opening', hint: 'Around the wrist, or where the sleeve ends.', group: 'Sleeves' },
  { key: 'topLength', label: 'Top / kurta length', hint: 'From the shoulder (near the neck) down to where the top should end.', group: 'Lengths', required: true },
  { key: 'bottomLength', label: 'Bottom length', hint: 'From the waist down to where the pants, sharara or lehenga should end.', group: 'Lengths', required: true },
  { key: 'height', label: 'Your height', hint: 'Without footwear.', group: 'Lengths' },
  { key: 'thigh', label: 'Thigh', hint: 'Around the fullest part of the thigh.', group: 'Lower body' },
  { key: 'knee', label: 'Knee', hint: 'Around the knee.', group: 'Lower body' },
  { key: 'ankle', label: 'Ankle / bottom opening', hint: 'Around the ankle, or the opening you prefer.', group: 'Lower body' },
];
