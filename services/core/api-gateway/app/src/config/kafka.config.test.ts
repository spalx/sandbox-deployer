import { kafkaAdapterOptions } from './kafka.config';

describe('kafkaAdapterOptions', () => {
  it('should sign in as the client and keep its failed events in its own topic', () => {
    expect(kafkaAdapterOptions('some-service', 'secret')).toEqual({
      sasl: { mechanism: 'scram-sha-512', username: 'some-service', password: 'secret' },
      deadLetterTopic: 'some-service.dead-letter',
    });
  });
});
