import type { PhoneAppMessages } from "./phone-app.en";

/** Ordene til mobilappen og den installerte administrasjonen på Din konto (D919, D920), på norsk bokmål, skrevet for hånd. */
export const phoneAppNb: PhoneAppMessages = {
  install: {
    title: "Installer appen",
    description: "Legg Kaizena Flow på hjemskjermen eller blant appene dine. Den åpnes for seg selv, får varsler og oppdaterer seg selv.",
    button: "Installer appen",
    how: "I Chrome eller Edge åpner du nettleserens meny (⋮) og velger Installer app, eller trykker installeringsikonet i adressefeltet.",
    ios: "På iPhone eller iPad: åpne siden i Safari, trykk Del og deretter Legg til på Hjem-skjerm.",
  },
  push: {
    blocked: "Varsler er slått av for Kaizena Flow i telefonens innstillinger.",
  },
};
