import CommandFailedError from '@/errors/command-failed.error';
import commandRunner from './command-runner.service';

const NODE = process.execPath;

describe('CommandRunner - run', () => {
  it('should return what the program wrote', async () => {
    await expect(commandRunner.run(NODE, ['-e', 'console.log("done")'], { label: 'Test' })).resolves.toBe('done\n');
  });

  it('should pass each argument as it is, never through a shell', async () => {
    const hostile = '$(touch /tmp/x); `id` && echo "a b" | cat > /tmp/y';

    const output = await commandRunner.run(NODE, ['-e', 'console.log(process.argv[1])', hostile], { label: 'Test' });

    expect(output).toBe(`${hostile}\n`);
  });

  it('should give the program its input and its variables', async () => {
    const script = 'process.stdin.on("data", (d) => console.log(String(d) + process.env.SANDBOX_ID))';

    const output = await commandRunner.run(NODE, ['-e', script], {
      label: 'Test',
      input: 'key-',
      env: { SANDBOX_ID: '42' },
    });

    expect(output).toBe('key-42\n');
  });

  it('should fail with the status and the error output', async () => {
    const run = commandRunner.run(NODE, ['-e', 'console.error("no space left"); process.exit(3)'], {
      label: 'Building',
    });

    await expect(run).rejects.toThrow(new CommandFailedError('Building', 3, 'no space left'));
    await expect(run).rejects.toMatchObject({ exitCode: 3, message: 'Building failed: no space left' });
  });

  it('should hand over output as it arrives instead of returning it', async () => {
    const chunks: string[] = [];

    const output = await commandRunner.run(NODE, ['-e', 'console.log("a"); console.error("b")'], {
      label: 'Test',
      onOutput: (chunk) => chunks.push(String(chunk)),
    });

    expect(output).toBe('');
    expect(chunks.sort()).toEqual(['a\n', 'b\n']);
  });

  it('should fail when the program does not exist', async () => {
    await expect(commandRunner.run('/no/such/program', [], { label: 'Test' })).rejects.toThrow('ENOENT');
  });

  it('should not fail because the program does not read its input', async () => {
    const run = commandRunner.run(NODE, ['-e', 'process.exit(0)'], { label: 'Test', input: 'x'.repeat(1_000_000) });

    await expect(run).resolves.toBe('');
  });

  it('should stop the program at its time limit', async () => {
    const run = commandRunner.run(NODE, ['-e', 'setTimeout(() => 0, 60000)'], { label: 'Listing', timeoutMs: 200 });

    await expect(run).rejects.toThrow('Listing took too long');
  });

  it('should stop the program when it is aborted, with the reason given', async () => {
    const controller = new AbortController();
    const reason = new Error('The sandbox was destroyed.');
    const run = commandRunner.run(NODE, ['-e', 'console.log("up"); setTimeout(() => 0, 60000)'], {
      label: 'Test',
      signal: controller.signal,
      onOutput: () => controller.abort(reason),
    });

    await expect(run).rejects.toBe(reason);
  });

  it('should not start the program when it is already aborted', async () => {
    const reason = new Error('stopped');

    await expect(commandRunner.run(NODE, [], { label: 'Test', signal: AbortSignal.abort(reason) })).rejects.toBe(
      reason
    );
  });
});

describe('CommandFailedError', () => {
  it('should give the status when the program wrote no error', () => {
    expect(new CommandFailedError('Starting', 125, ' ').message).toBe('Starting failed with status 125');
    expect(new CommandFailedError('Starting', null, '').message).toBe('Starting failed with status unknown');
  });

  it('should keep only the end of a long error', () => {
    const { message } = new CommandFailedError('Starting', 1, `${'x'.repeat(5_000)} the end`);

    expect(message.length).toBeLessThan(600);
    expect(message).toMatch(/ the end$/);
  });
});
