export const EQUIPMENT_CONTROLS = Object.freeze(
  [
    [['KeyQ', 'KeyJ'], 'X'],
    [['KeyE', 'KeyK'], 'Y'],
    [['Digit1', 'KeyL'], 'D-pad ←'],
    [['Digit4', 'Semicolon'], 'D-pad →'],
  ].map(([keys, gamepad]) => {
    const [keyboard, alternateKeyboard] = keys.map((key) =>
      key === 'Semicolon' ? ';' : key.replace(/^(Key|Digit)/, ''),
    );
    return {
      keys,
      keyboard,
      alternateKeyboard,
      gamepad,
      label: `${keyboard} / ${alternateKeyboard} / ${gamepad}`,
    };
  }),
);
