import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Dialog } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { TextField } from '../ui/TextField';

/** Deleting asks the creator to type the trip name, so it can never happen by a stray click. */
export function DeleteTripDialog({ open, trip, onClose, onConfirm, deleting }) {
  const [typed, setTyped] = useState('');
  const matches = typed.trim() === trip?.name;

  const close = () => {
    if (deleting) return;
    setTyped('');
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Delete this trip?"
      description="The trip disappears from Tripzy for everyone in it, and nobody can settle up in it any more. Its expenses, payments and history are kept on the server, but this can't be undone from the app."
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={deleting}>
            Keep trip
          </Button>
          <Button variant="dangerSolid" icon={Trash2} disabled={!matches} loading={deleting} loadingText="Deleting…" onClick={onConfirm}>
            Delete trip
          </Button>
        </>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (matches && !deleting) onConfirm();
        }}
      >
        <TextField
          label={
            <>
              Type <strong className="select-all">{trip?.name}</strong> to confirm
            </>
          }
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          autoComplete="off"
          data-autofocus
          hint="Tip: archiving keeps a trip without showing it in your list."
        />
      </form>
    </Dialog>
  );
}
