-- PauseCon 2027 is PauseCon UK 2027, at /pausecon-uk-2027. Its sign-up
-- form keeps its name, pausecon-london-2027, which no one sees.

UPDATE conferences SET slug = 'pausecon-uk-2027', name = 'PauseCon UK 2027'
WHERE slug = 'pausecon-london-2027';
