import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiError, renderApp, signedInState, testUser } from '../../test/utils';
import { userService } from '../../services/userService';

vi.mock('../../services/userService', () => ({
  userService: { getMe: vi.fn(), updateMe: vi.fn(), changePassword: vi.fn(), requestEmailChange: vi.fn() },
}));
vi.mock('../../services/authService', () => ({ authService: { refresh: vi.fn(), logout: vi.fn().mockResolvedValue({}) } }));

describe('profile page', () => {
  it('shows account information', async () => {
    renderApp('/profile', { preloadedState: signedInState() });
    expect(await screen.findByRole('heading', { name: 'Alex Rivera' })).toBeInTheDocument();
    expect(screen.getAllByText('alex@example.com').length).toBeGreaterThan(0);
    expect(screen.getByText(/Verified/)).toBeInTheDocument();
    expect(screen.getByText('active')).toBeInTheDocument();
    expect(screen.getByText('Not selected yet')).toBeInTheDocument();
  });

  it('logs out after confirming in the dialog', async () => {
    const user = userEvent.setup();
    const { store, router } = renderApp('/profile', { preloadedState: signedInState() });
    await user.click(await screen.findByRole('button', { name: 'Log out' }));
    const dialog = screen.getByRole('dialog', { name: 'Log out of Tripzy?' });
    await user.click(within(dialog).getByRole('button', { name: 'Log out' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(store.getState().auth.accessToken).toBeNull();
    expect(store.getState().user.current).toBeNull();
  });
});

describe('edit profile', () => {
  beforeEach(() => vi.clearAllMocks());

  it('validates and saves a new name', async () => {
    userService.updateMe.mockResolvedValue({ ...testUser, full_name: 'Alex Morgan' });
    const user = userEvent.setup();
    const { store } = renderApp('/profile/edit', { preloadedState: signedInState() });
    const input = await screen.findByLabelText('Full name');
    const save = screen.getByRole('button', { name: 'Save changes' });
    expect(save).toBeDisabled(); // nothing changed yet

    await user.clear(input);
    await user.type(input, 'A');
    await user.click(save);
    expect(await screen.findByText('Name must be at least 2 characters')).toBeInTheDocument();
    expect(userService.updateMe).not.toHaveBeenCalled();

    await user.type(input, 'lex   Morgan ');
    await user.click(save);
    await waitFor(() => expect(userService.updateMe).toHaveBeenCalledWith({ full_name: 'Alex Morgan' }));
    expect(await screen.findByText('Your name has been updated.')).toBeInTheDocument();
    expect(store.getState().user.current.full_name).toBe('Alex Morgan');
  });

  it('requests an email change and maps server errors to fields', async () => {
    userService.requestEmailChange.mockRejectedValueOnce(
      apiError(400, 'invalid_current_password', 'Your current password is incorrect.'),
    );
    userService.requestEmailChange.mockResolvedValueOnce({ message: 'sent', pending_email: 'new@example.com' });
    const user = userEvent.setup();
    renderApp('/profile/edit', { preloadedState: signedInState() });
    await user.type(await screen.findByLabelText('New email address'), 'new@example.com');
    await user.type(screen.getByLabelText('Current password', { selector: 'input' }), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Send confirmation link' }));
    expect(await screen.findByText('Your current password is incorrect.')).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Current password', { selector: 'input' }));
    await user.type(screen.getByLabelText('Current password', { selector: 'input' }), 'Sup3r$ecret!');
    await user.click(screen.getByRole('button', { name: 'Send confirmation link' }));
    expect(await screen.findByText('Confirm your new email')).toBeInTheDocument();
    expect(userService.requestEmailChange).toHaveBeenLastCalledWith({ newEmail: 'new@example.com', currentPassword: 'Sup3r$ecret!' });
  });
});

describe('avatar selection', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders 25 avatars and saves the selected one', async () => {
    userService.updateMe.mockImplementation(async (changes) => ({ ...testUser, ...changes }));
    const user = userEvent.setup();
    const { store, router } = renderApp('/profile/avatar', { preloadedState: signedInState() });
    const group = await screen.findByRole('radiogroup', { name: 'Choose your avatar' });
    const radios = within(group).getAllByRole('radio');
    expect(radios).toHaveLength(25);
    expect(screen.getByRole('button', { name: 'Save avatar' })).toBeDisabled();

    await user.click(within(group).getByRole('radio', { name: 'Kai' }));
    expect(within(group).getByRole('radio', { name: 'Kai' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('Preview: not saved yet')).toBeInTheDocument();

    await user.keyboard('{ArrowRight}');
    expect(within(group).getByRole('radio', { name: 'Zuri' })).toHaveAttribute('aria-checked', 'true');
    expect(within(group).getByRole('radio', { name: 'Zuri' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Save avatar' }));
    await waitFor(() => expect(userService.updateMe).toHaveBeenCalledWith({ avatar_id: 'avatar-03' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/profile'));
    expect(store.getState().user.current.avatar_id).toBe('avatar-03');
  });

  it('marks the current avatar as selected', async () => {
    renderApp('/profile/avatar', { preloadedState: signedInState({ ...testUser, avatar_id: 'avatar-20' }) });
    const group = await screen.findByRole('radiogroup');
    expect(within(group).getByRole('radio', { name: 'Rosa' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('Your current avatar')).toBeInTheDocument();
  });
});

describe('change password', () => {
  beforeEach(() => vi.clearAllMocks());

  it('updates the password and the in-memory session', async () => {
    userService.changePassword.mockResolvedValue({ access_token: 'new-token', expires_in: 900, user: testUser });
    const user = userEvent.setup();
    const { store, router } = renderApp('/profile/password', { preloadedState: signedInState() });
    await user.type(await screen.findByLabelText('Current password', { selector: 'input' }), 'Sup3r$ecret!');
    await user.type(screen.getByLabelText('New password', { selector: 'input' }), 'Sup3r$ecret!');
    await user.type(screen.getByLabelText('Confirm new password', { selector: 'input' }), 'Sup3r$ecret!');
    await user.click(screen.getByRole('button', { name: 'Update password' }));
    expect(await screen.findByText('New password must be different from the current one')).toBeInTheDocument();
    expect(userService.changePassword).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText('New password', { selector: 'input' }));
    await user.type(screen.getByLabelText('New password', { selector: 'input' }), 'Fr3sh$Passw0rd');
    await user.clear(screen.getByLabelText('Confirm new password', { selector: 'input' }));
    await user.type(screen.getByLabelText('Confirm new password', { selector: 'input' }), 'Fr3sh$Passw0rd');
    await user.click(screen.getByRole('button', { name: 'Update password' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/profile'));
    expect(store.getState().auth.accessToken).toBe('new-token');
  });
});
