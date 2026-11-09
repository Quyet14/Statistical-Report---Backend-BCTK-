import 'reflect-metadata';
import { validateSync } from 'class-validator';
import { CreateIncidentDto } from './hospital-operations.dto';

describe('CreateIncidentDto', () => {
  const validIncident = () =>
    Object.assign(new CreateIncidentDto(), {
      taskId: 1,
      checklistItemId: 2,
      assigneeId: 3,
      title: 'Kiểm tra thiết bị',
      description: 'Thiết bị không hoạt động',
      severity: 'medium',
      dueDate: '2026-11-02',
    });

  it('requires an actionable description for checklist failures', () => {
    const incident = validIncident();
    incident.description = '';

    expect(
      validateSync(incident).some((error) => error.property === 'description'),
    ).toBe(true);
  });

  it('accepts a description with at least three characters', () => {
    expect(validateSync(validIncident())).toHaveLength(0);
  });
});
