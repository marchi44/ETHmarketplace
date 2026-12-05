// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract Marketplace {
    enum Statusas {
        Sumoketa,
        Patvirtinta,
        Pristatyta,
        Ivykdyta,
        Atsaukta
    }

    struct Preke {
        uint256 id;
        address pardavejas;
        string pavadinimas;
        uint256 kainaWei;
        uint256 pristatymoKainaWei;
        uint256 likutis;
        bool arAktyvus;
    }
    
    struct prekiuKiekis {
        uint256 prekesId;
        uint256 kiekis;
    }

    struct Uzsakymas {
        uint256 id;
        prekiuKiekis[] prekes;
        address pirkejas;
        address pardavejas;
        address kurjeris;
        Statusas statusas;
        uint256 sumaWei;
        uint256 pristatymoKainaWei;
        uint256 patvirtinimoDeadline;
        uint256 pristatymoDeadline;
    }
}
