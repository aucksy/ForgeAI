# Design

JSON.parse in V8 quotes the start of the text in its message ("Unexpected token 'a', "name=Asha&p"... is not valid JSON"). A fixed reason is enough to find a fault: the call's name, "not JSON", and the length.
selfJoin.js, phoneCode.js, phoneInbound.js and whatsappHook.js already do it.

## Impact map
none: only the words of 9 log lines change; no answer, no stored row, no screen.
