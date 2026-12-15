// Réponses du tableau Word regroupées par libellé, dans l’ordre des questions.
(() => {
  const columnLetters = Object.fromEntries(window.QUIZ_SERVICES.map(({ id, letter }) => [id, letter]));
  const a = (text, ...serviceIds) => ({
    text,
    serviceIds,
    letters: serviceIds.map(id => columnLetters[id]).sort().join(''),
  });

  window.QUIZ_QUESTIONS = [
    {
      question: "Quel logiciel métier te vend du rêve ?",
      illustration: '01-logiciels',
      answers: [
        a("Domino", 'animation-education'),
        a("Titan", 'social'),
        a("Quel quoi ?", 'police-municipale', 'pas-fait-pour-la-mairie'),
        a("Mainti4", 'services-techniques'),
        a("3D Ouest", 'conseil-population'),
        a("Kolok, E-delib, PhaseWeb, trop dur de choisir, je les adore tous !", 'administration'),
      ],
    },
    {
      question: "Si tu avais le choix, tu ne travaillerais que...",
      illustration: '02-lieu-de-travail',
      answers: [
        a("En extérieur", 'animation-education', 'police-municipale', 'services-techniques'),
        a("En intérieur", 'social', 'conseil-population', 'administration'),
        a("Depuis mon canapé", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Quel est le meilleur moyen de te contacter ?",
      illustration: '03-contact',
      answers: [
        a("WhatsApp", 'animation-education'),
        a("Sur un fixe", 'social', 'conseil-population'),
        a("Sur ton portable", 'police-municipale'),
        a("En te croisant quelque part", 'services-techniques'),
        a("Par mail", 'administration'),
        a("Par fax, pigeon voyageur, MSN", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Côté vestimentaire, tu privilégies plutôt un style...",
      illustration: '04-tenue',
      answers: [
        a("Décontracté : jogging et sweat", 'animation-education'),
        a("Blouse et pantalon large", 'social'),
        a("Total look bleu", 'police-municipale'),
        a("Couleurs flashy", 'services-techniques'),
        a("Formel : blazer, chemise", 'conseil-population', 'administration'),
        a("Pyjama pilou pilou", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Dans quelles chaussures te sens-tu le plus à l’aise ?",
      illustration: '05-chaussures',
      answers: [
        a("Des baskets", 'animation-education'),
        a("Des Crocs", 'social'),
        a("Des chaussures de randonnée", 'police-municipale', 'services-techniques'),
        a("Des souliers ou bottines", 'conseil-population', 'administration'),
        a("Pieds nus", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Avec qui préfères-tu passer ta journée ?",
      illustration: '06-compagnie',
      answers: [
        a("Des enfants", 'animation-education'),
        a("Des personnes âgées", 'social'),
        a("Ta voiture", 'police-municipale'),
        a("Tes collègues", 'services-techniques', 'administration'),
        a("Des inconnus", 'conseil-population'),
        a("Toi-même", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Comment réagis-tu en cas de situation conflictuelle ?",
      illustration: '07-desaccord',
      answers: [
        a("Tu pars bouder dans ton coin", 'animation-education'),
        a("Tu es calme, façon passif-agressif", 'social', 'conseil-population'),
        a("Tu mets un PV", 'police-municipale'),
        a("Tu râles", 'services-techniques'),
        a("Tu te mets en télétravail", 'administration'),
        a("Coup de boule !", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Lequel de ces objets emporterais-tu sur une île déserte ?",
      illustration: '08-ile-deserte',
      answers: [
        a("Un Posca pailleté", 'animation-education'),
        a("Un pèse-personne à roulettes", 'social'),
        a("Une caméra piéton", 'police-municipale'),
        a("Une tondeuse à gazon", 'services-techniques'),
        a("Un toner d'imprimante", 'conseil-population'),
        a("Un bureau relevable", 'administration'),
        a("Un parachute", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Avec quel véhicule pars-tu en vacances ?",
      illustration: '09-vacances',
      answers: [
        a("Un minibus", 'animation-education', 'conseil-population'),
        a("Un minibus PMR", 'social'),
        a("Un SUV", 'police-municipale', 'pas-fait-pour-la-mairie'),
        a("La mini-pelle Kubota KX41-2 V", 'services-techniques'),
        a("Un Kangoo", 'administration'),
      ],
    },
    {
      question: "À quel moment de la journée es-tu le plus opérationnel ?",
      illustration: '10-rythme',
      answers: [
        a("Tout le temps !", 'animation-education'),
        a("9h-17h", 'social', 'conseil-population', 'administration'),
        a("Le matin", 'police-municipale', 'services-techniques'),
        a("À partir de 18h", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Quel est ton repas favori ?",
      illustration: '11-repas',
      answers: [
        a("Le goûter", 'animation-education'),
        a("Le souper", 'social'),
        a("Le café", 'police-municipale'),
        a("Le p'tit déj", 'services-techniques'),
        a("Le déjeuner", 'conseil-population', 'administration'),
        a("L'apéro", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Pendant ta pause déjeuner, tu préfères...",
      illustration: '12-pause-dejeuner',
      answers: [
        a("Faire un jeu de société... et commérer", 'animation-education'),
        a("Regarder les infos... et commérer", 'social'),
        a("Faire du sport... et commérer", 'police-municipale'),
        a("Tirer ou pointer... et commérer", 'services-techniques'),
        a("Parler boulot... et commérer", 'conseil-population', 'administration'),
        a("Faire la sieste", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Si tu étais un animal ?",
      illustration: '13-animaux',
      answers: [
        a("Une loutre", 'animation-education'),
        a("Un berger australien", 'social'),
        a("Un guépard", 'police-municipale'),
        a("Un castor", 'services-techniques'),
        a("Un hibou", 'conseil-population'),
        a("Un poisson rouge", 'administration'),
        a("Un paresseux", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Tu préfères être",
      illustration: '14-mouvement',
      answers: [
        a("En mouvement", 'animation-education', 'social'),
        a("En voiture", 'police-municipale'),
        a("Debout", 'services-techniques'),
        a("Assis", 'conseil-population', 'administration'),
        a("Sur un sofa", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Quel est ton rapport aux règles ?",
      illustration: '15-regle',
      answers: [
        a("Tu fais preuve de souplesse", 'animation-education', 'social'),
        a("Tu aimes rappeler aux autres qu’elles existent", 'police-municipale', 'conseil-population'),
        a("Ça sert à tracer des traits", 'services-techniques', 'pas-fait-pour-la-mairie'),
        a("Tu les appliques à la lettre", 'administration'),
      ],
    },
    {
      question: "La transversalité, ça t’inspire quoi ?",
      illustration: '16-transversalite',
      answers: [
        a("Seul on va plus vite, ensemble on va plus loin", 'animation-education'),
        a("La débrouille, l'entraide", 'social'),
        a("L'occasion de refiler une tâche à un autre service", 'police-municipale'),
        a("Des réunions supplémentaires à caler", 'services-techniques'),
        a("Pas mal si les tâches sont bien réparties", 'conseil-population', 'administration'),
        a("Je connais bien, j'ai fait de la gym au collège", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Quelle est ton expression favorite ?",
      illustration: '17-proverbe',
      answers: [
        a("« Trop bon trop con »", 'animation-education'),
        a("« L’espoir fait vivre »", 'social'),
        a("« Qui peut le plus peut le moins »", 'police-municipale'),
        a("« Le travail c’est la santé, ne rien faire c’est la conserver »", 'services-techniques'),
        a("« À chaque jour suffit sa peine »", 'conseil-population'),
        a("« On n’est jamais mieux servis que par soi-même »", 'administration'),
        a("« Sea, sex and sun »", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Quelles sont tes vacances idéales ?",
      illustration: '18-vacances-ideales',
      answers: [
        a("Un séjour à Disneyland", 'animation-education'),
        a("Peu importe tant que je suis en famille ou entre amis", 'social', 'conseil-population'),
        a("Un séjour millimétré", 'police-municipale'),
        a("Une cabane au bord d’un lac", 'services-techniques'),
        a("Un bel hôtel dans une grande ville", 'administration'),
        a("Le Club Med", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "Dans ta voiture ou ton sac, il y a toujours...",
      illustration: '19-voiture-sac',
      answers: [
        a("Une enceinte Bluetooth", 'animation-education'),
        a("Une mini-trousse à pharmacie", 'social'),
        a("Un éthylotest et un gilet jaune", 'police-municipale'),
        a("Un couteau-suisse", 'services-techniques'),
        a("Un bloc-notes et un crayon", 'conseil-population'),
        a("Tes papiers bien rangés dans une pochette", 'administration'),
        a("Ton passeport et un billet d’avion", 'pas-fait-pour-la-mairie'),
      ],
    },
    {
      question: "On te confie l’organisation d’un événement, tu penses tout de suite...",
      illustration: '20-evenement',
      answers: [
        a("Playlist et petits jeux", 'animation-education', 'social'),
        a("Au buffet", 'police-municipale'),
        a("Installation des tables, barnums et enceintes", 'services-techniques'),
        a("À réserver une salle", 'conseil-population'),
        a("Budget et liste des invités", 'administration'),
      ],
    },
    {
      question: "Quel genre de personne es-tu en réunion ?",
      illustration: '21-reunion',
      answers: [
        a("Celle qui s’éparpille et déborde sur les sujets", 'animation-education', 'social'),
        a("Celle qui est perdue dans ses pensées", 'police-municipale', 'conseil-population'),
        a("Celle qui répond aux appels", 'services-techniques'),
        a("Celle qui garde le cap et donne le rythme", 'administration'),
        a("Celle qui n’écoute rien", 'pas-fait-pour-la-mairie'),
      ],
    },
  ];
})();
