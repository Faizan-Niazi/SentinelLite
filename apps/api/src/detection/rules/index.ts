import { DetectionRule } from '../detection-rule.interface';
import { bruteForceRule } from './brute-force.rule';
import { bruteForceSuccessRule } from './brute-force-success.rule';
import { privilegeEscalationRule } from './privilege-escalation.rule';
import { massExportRule } from './mass-export.rule';

// Registered built-in detection rules. Dynamic threshold rules from the
// database are also evaluated by DetectionService.
export const DETECTION_RULES: DetectionRule[] = [
  bruteForceRule,
  bruteForceSuccessRule,
  privilegeEscalationRule,
  massExportRule,
];
