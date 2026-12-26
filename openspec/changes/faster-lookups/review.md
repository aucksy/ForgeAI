# Review (25 Dec 2026)

Each of the 10 audit rows was read again in the newest version of its table and function: 4 are true and covered, 3 are covered in part, 3 are left out.
- Left out: links to a staff login, a gym or a payment line. They are followed only when a whole gym is deleted.
- Left out: the owner's list of our looks (0097). The function must ask in another way; an index cannot help.
- Lock: a table that is busy for 3 seconds stops the file, and nothing is made. Run it again.
- The three-second limit is taken back at the end of the file, so the next file in the same window is not cut short.
