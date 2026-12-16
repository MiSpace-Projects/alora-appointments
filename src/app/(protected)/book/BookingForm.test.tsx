import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BookingForm, type FamilyOption, type ServiceOption } from './BookingForm';

jest.mock('./actions', () => ({ createBookingAction: jest.fn() }));
jest.mock('./voice-actions', () => ({ interpretVoiceBookingAction: jest.fn() }));
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
}));
jest.mock('sonner', () => ({
  toast: { success: jest.fn(), error: jest.fn(), message: jest.fn() },
}));

const families: FamilyOption[] = [
  { slug: 'nail-art', title: 'Nail Art' },
  { slug: 'makeup', title: 'Makeup' },
];

const service = (id: string, familySlug: string, name: string): ServiceOption => ({
  id,
  familySlug,
  name,
  priceCents: 25000,
  priceType: 'FIXED',
  priceMaxCents: null,
  durationMinutes: 60,
  pointsAwarded: 25,
});

const services = [
  service('n1', 'nail-art', 'Gel-X Short'),
  service('n2', 'nail-art', 'Soak-off'),
  service('m1', 'makeup', 'Full Glam'),
];

const serviceNames = (): string[] =>
  within(screen.getByLabelText('Service'))
    .getAllByRole('option')
    .filter((option) => option.getAttribute('value'))
    .map((option) => option.textContent ?? '');

describe('BookingForm family-first selection', () => {
  it('lists no services until a service type is chosen', () => {
    render(<BookingForm families={families} services={services} onlinePaymentAvailable={false} />);
    expect(serviceNames()).toEqual([]);
  });

  it('only lists services from the chosen family', async () => {
    const user = userEvent.setup();
    render(<BookingForm families={families} services={services} onlinePaymentAvailable={false} />);

    await user.selectOptions(screen.getByLabelText('Service type'), 'nail-art');
    expect(serviceNames()).toEqual(['Gel-X Short · R250', 'Soak-off · R250']);

    await user.selectOptions(screen.getByLabelText('Service type'), 'makeup');
    expect(serviceNames()).toEqual(['Full Glam · R250']);
  });

  it('clears a chosen service when switching to another family', async () => {
    const user = userEvent.setup();
    render(<BookingForm families={families} services={services} onlinePaymentAvailable={false} />);

    await user.selectOptions(screen.getByLabelText('Service type'), 'nail-art');
    await user.selectOptions(screen.getByLabelText('Service'), 'n1');
    await user.selectOptions(screen.getByLabelText('Service type'), 'makeup');

    expect(screen.getByLabelText<HTMLSelectElement>('Service').value).toBe('');
  });

  it('opens on the family of a deep-linked service', () => {
    render(
      <BookingForm
        families={families}
        services={services}
        preselectedServiceId="m1"
        onlinePaymentAvailable={false}
      />,
    );
    expect(screen.getByLabelText<HTMLSelectElement>('Service type').value).toBe('makeup');
    expect(screen.getByLabelText<HTMLSelectElement>('Service').value).toBe('m1');
  });
});

describe('BookingForm points', () => {
  const reviewWith = async (pointsBalance: number) => {
    const user = userEvent.setup();
    render(
      <BookingForm
        families={families}
        services={services}
        preselectedServiceId="n1"
        onlinePaymentAvailable={false}
        pointsBalance={pointsBalance}
      />,
    );
    await user.type(screen.getByLabelText(/Date & time/), '2030-03-04T10:00');
    await user.click(screen.getByRole('button', { name: 'Review booking' }));
    return user;
  };

  it('offers points in 100 steps up to half the price and lowers the total', async () => {
    const { createBookingAction } = jest.requireMock('./actions') as {
      createBookingAction: jest.Mock;
    };
    createBookingAction.mockResolvedValue({ ok: true, bookingId: 'b1' });
    const user = await reviewWith(450);

    const picker = screen.getByLabelText<HTMLSelectElement>('Use your points');
    expect(
      within(picker)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Don’t use points', '100 points · R50 off', '200 points · R100 off']);

    await user.selectOptions(picker, '200');
    expect(screen.getByText('R150')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirm booking' }));
    expect(createBookingAction).toHaveBeenCalledWith(
      expect.objectContaining({ serviceId: 'n1', redeemPoints: 200 }),
    );
  });

  it('hides the picker when there are not enough points', async () => {
    await reviewWith(99);
    expect(screen.queryByLabelText('Use your points')).not.toBeInTheDocument();
  });
});

describe('BookingForm voice', () => {
  let clock = 0;

  class FakeRecorder {
    static isTypeSupported = () => true;
    state: 'inactive' | 'recording' = 'inactive';
    mimeType = 'audio/webm';
    ondataavailable: ((event: { data: Blob }) => void) | null = null;
    onstop: (() => void) | null = null;
    start() {
      this.state = 'recording';
    }
    stop() {
      this.state = 'inactive';
      this.ondataavailable?.({ data: new Blob(['x'.repeat(2_000)], { type: 'audio/webm' }) });
      this.onstop?.();
    }
  }

  const getUserMedia = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    clock = 0;
    jest.spyOn(Date, 'now').mockImplementation(() => clock);
    Object.assign(globalThis, { MediaRecorder: FakeRecorder });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });
    getUserMedia.mockResolvedValue({ getTracks: () => [{ stop: jest.fn() }] });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const voiceAction = () =>
    (jest.requireMock('./voice-actions') as { interpretVoiceBookingAction: jest.Mock })
      .interpretVoiceBookingAction;

  const renderVoice = (voiceBookingAvailable = true) =>
    render(
      <BookingForm
        families={families}
        services={services}
        onlinePaymentAvailable={false}
        voiceBookingAvailable={voiceBookingAvailable}
      />,
    );

  it('stays hidden unless voice booking is available', () => {
    renderVoice(false);
    expect(screen.queryByRole('button', { name: 'Start recording' })).not.toBeInTheDocument();
  });

  it('fills the form from what the customer said and leaves confirming to them', async () => {
    voiceAction().mockResolvedValue({
      ok: true,
      transcript: 'Soak-off next Friday at ten, short square please',
      fields: { serviceId: 'n2', startsAt: '2030-03-08T10:00', notes: 'Short square please' },
      missing: [],
      notices: [],
    });
    const user = userEvent.setup();
    renderVoice();

    await user.click(screen.getByRole('button', { name: 'Start recording' }));
    clock = 5_000;
    await user.click(screen.getByRole('button', { name: 'Stop recording' }));

    expect(await screen.findByText(/Soak-off next Friday at ten/)).toBeInTheDocument();
    expect(screen.getByLabelText<HTMLSelectElement>('Service type').value).toBe('nail-art');
    expect(screen.getByLabelText<HTMLSelectElement>('Service').value).toBe('n2');
    expect(screen.getByLabelText<HTMLInputElement>(/Date & time/).value).toBe('2030-03-08T10:00');
    expect(screen.getByLabelText<HTMLTextAreaElement>(/Notes/).value).toBe('Short square please');
    expect(screen.getByText(/Check everything below before you continue/)).toBeInTheDocument();

    const sent = voiceAction().mock.calls[0][0] as FormData;
    expect(sent.get('audio')).toBeInstanceOf(Blob);
    const { createBookingAction } = jest.requireMock('./actions') as {
      createBookingAction: jest.Mock;
    };
    expect(createBookingAction).not.toHaveBeenCalled();
  });

  it('says what is still missing', async () => {
    voiceAction().mockResolvedValue({
      ok: true,
      transcript: 'something for my nails',
      fields: { serviceId: null, startsAt: null, notes: null },
      missing: ['service', 'time'],
      notices: [],
    });
    const user = userEvent.setup();
    renderVoice();

    await user.click(screen.getByRole('button', { name: 'Start recording' }));
    clock = 5_000;
    await user.click(screen.getByRole('button', { name: 'Stop recording' }));

    expect(await screen.findByText('Choose the service below.')).toBeInTheDocument();
    expect(screen.getByText('Choose the date and time below.')).toBeInTheDocument();
  });

  it('does not send a recording that is too short', async () => {
    const user = userEvent.setup();
    renderVoice();

    await user.click(screen.getByRole('button', { name: 'Start recording' }));
    clock = 300;
    await user.click(screen.getByRole('button', { name: 'Stop recording' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('That was too short');
    expect(voiceAction()).not.toHaveBeenCalled();
  });

  it('explains a blocked microphone', async () => {
    getUserMedia.mockRejectedValue(new DOMException('denied', 'NotAllowedError'));
    const user = userEvent.setup();
    renderVoice();

    await user.click(screen.getByRole('button', { name: 'Start recording' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Microphone access is blocked');
  });

  it('shows the server error when voice fails', async () => {
    voiceAction().mockResolvedValue({ ok: false, error: 'Our speech service is busy.' });
    const user = userEvent.setup();
    renderVoice();

    await user.click(screen.getByRole('button', { name: 'Start recording' }));
    clock = 5_000;
    await user.click(screen.getByRole('button', { name: 'Stop recording' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Our speech service is busy.');
  });
});
