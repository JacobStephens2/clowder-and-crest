# Domain glossary

- **Cloud Save** - An optional account-held whole-save copy for a Save slot. Local play works without it; replacing a copy requires the existing explicit conflict choice.
- **Save slot** - One of three independently addressable whole-guild saves. Upload ordering and debounce belong to each slot, regardless of which guild is active.
- **Save slot activation** - Entering play in a selected Save slot by establishing its checkpoint as the live guild before session startup or autosave.
- **Live Save slot checkpoint** - A serialized checkpoint of the active guild committed to its numbered Save slot during play. Continue reads the numbered checkpoint. The compatibility copy may be refreshed after that commit.
- **Upload snapshot** - A detached, slot-bound JSON checkpoint owned by Cloud Sync from synchronous capture through scheduling, transport, retry, and acknowledgment. Caller mutations cannot change its transmitted value or fingerprint; a retry captures the latest persisted Save slot anew.
- **Sync baseline** - The opaque server hash paired with the local fingerprint of the accepted Upload snapshot or the persisted local checkpoint of a download. It acknowledges only that checkpoint. Later local progress remains local-newer. Failed, conflicting, or obsolete responses cannot establish a new baseline.
