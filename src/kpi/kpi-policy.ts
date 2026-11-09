import { BadRequestException } from '@nestjs/common';
export type KpiPolicyConfig = {
  completionWeight: number;
  onTimeWeight: number;
  volumeWeight: number;
  target: number;
  low: number;
  medium: number;
  high: number;
};
export const defaultPolicy: KpiPolicyConfig = {
  completionWeight: 100,
  onTimeWeight: 0,
  volumeWeight: 0,
  target: 0,
  low: 1,
  medium: 1,
  high: 1,
};
export function validateKpiPolicy(value: KpiPolicyConfig) {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new BadRequestException('Cấu hình KPI không hợp lệ');
  const weights = [
    value.completionWeight,
    value.onTimeWeight,
    value.volumeWeight,
  ];
  if (
    weights.some((v) => !Number.isFinite(v) || v < 0 || v > 100) ||
    Math.abs(weights.reduce((a, b) => a + b, 0) - 100) > 0.001
  )
    throw new BadRequestException('Tổng trọng số phải bằng 100%');
  if (
    !Number.isFinite(value.target) ||
    value.target < 0 ||
    value.target > 100000 ||
    (value.volumeWeight > 0 && value.target <= 0)
  )
    throw new BadRequestException('Cần chỉ tiêu lớn hơn 0 khi chấm khối lượng');
  for (const weight of [value.low, value.medium, value.high])
    if (!Number.isFinite(weight) || weight < 0.25 || weight > 10)
      throw new BadRequestException('Hệ số công việc từ 0,25 đến 10');
  return value;
}
export function calculateKpi(
  tasks: Array<{
    status: string;
    priority?: string;
    dueDate?: string;
    completedDay?: string;
  }>,
  config = defaultPolicy,
) {
  validateKpiPolicy(config);
  const effort = (task: (typeof tasks)[number]) =>
    config[
      String(task.priority ?? 'medium').toLowerCase() as
        'low' | 'medium' | 'high'
    ] ?? config.medium;
  const completed = tasks.filter((t) => t.status === 'done');
  const weightedTotal = tasks.reduce((sum, t) => sum + effort(t), 0);
  const weightedCompleted = completed.reduce((sum, t) => sum + effort(t), 0);
  const dated = completed.filter((t) => !!t.completedDay && !!t.dueDate);
  const knownEffort = dated.reduce((sum, t) => sum + effort(t), 0);
  const onTimeEffort = dated
    .filter((t) => t.completedDay! <= t.dueDate!)
    .reduce((sum, t) => sum + effort(t), 0);
  const completionRate = weightedTotal
      ? (weightedCompleted * 100) / weightedTotal
      : 0,
    onTimeRate = knownEffort ? (onTimeEffort * 100) / knownEffort : 0,
    volumeAttainment = config.target
      ? Math.min(100, (weightedCompleted * 100) / config.target)
      : 0;
  return {
    score:
      Math.round(
        (completionRate * config.completionWeight +
          onTimeRate * config.onTimeWeight +
          volumeAttainment * config.volumeWeight) *
          100,
      ) / 10000,
    weightedTotal,
    weightedCompleted,
    completionRate,
    onTimeRate,
    volumeAttainment,
    provisional: config.onTimeWeight > 0 && dated.length < completed.length,
    policyConfig: config,
  };
}
