import AuditLogEntity from './audit-log.entity';

function buildEntity(overrides: Partial<AuditLogEntity> = {}): AuditLogEntity {
  return Object.assign(new AuditLogEntity(), {
    id: 'a1b2c3d4-0000-4000-8000-000000000001',
    author_id: 'user-7',
    author_name: 'Dana',
    action: 'customer.update',
    target_id: 'customer-42',
    date: new Date('2026-10-19T10:00:00.000Z'),
    meta: { plan: '200GB' },
    created_at: new Date('2026-10-19T10:00:01.000Z'),
    ...overrides,
  });
}

describe('AuditLogEntity - output', () => {
  it('should return the author, action, target, date and meta, and nothing else', () => {
    expect(buildEntity().output()).toEqual({
      author: { id: 'user-7', name: 'Dana' },
      action: 'customer.update',
      target_id: 'customer-42',
      date: new Date('2026-10-19T10:00:00.000Z'),
      meta: { plan: '200GB' },
    });
  });

  it('should_put_the_author_back_together_from_its_id_and_name', () => {
    // Act
    const { author } = buildEntity({ author_id: 'user-9', author_name: 'Noa Cohen' }).output();

    // Assert
    expect(author).toEqual({ id: 'user-9', name: 'Noa Cohen' });
  });

  it('should_return_an_empty_name_when_none_was_stored', () => {
    // Act
    const { author } = buildEntity({ author_name: null }).output();

    // Assert
    expect(author).toEqual({ id: 'user-7', name: '' });
  });

  it('should return an empty meta for a log saved without one', () => {
    expect(buildEntity({ meta: null }).output().meta).toEqual({});
  });
});
