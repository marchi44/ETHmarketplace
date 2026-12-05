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

    uint256 public constant PATVIRTINIMO_LAIKAS = 1 days;
    uint256 public constant PRISTATYMO_LAIKAS = 3 days;

    uint256 public kitaPrekesId = 1;
    uint256 public kitoUzsakymoId = 1;

    mapping(uint256 => Preke) public prekes;
    mapping(uint256 => Uzsakymas) public uzsakymai;
    mapping(address => uint256) public likuciaiAtsiemimui;

    event PrekePaskelbta(
        uint256 indexed prekesId,
        address indexed pardavejas,
        string pavadinimas,
        uint256 kainaWei,
        uint256 pristatymoKainaWei,
        uint256 likutis
    );
    event PrekeDeaktyvuota(uint256 indexed prekesId);
    event UzsakymasSukurtas(
        uint256 indexed uzsakymoId,
        address indexed pirkejas,
        address indexed pardavejas,
        uint256 bendraSumaWei
    );
    event UzsakymasPatvirtintas(
        uint256 indexed uzsakymoId,
        address indexed kurjeris,
        uint256 pristatymoDeadline
    );
    event UzsakymasPristatytas(uint256 indexed uzsakymoId);
    event UzsakymasIvykdytas(uint256 indexed uzsakymoId);
    event UzsakymasAtsauktas(uint256 indexed uzsakymoId);
    event LesosAtsiimtos(address indexed gavejas, uint256 sumaWei);

    function paskelbtiPreke(
        string calldata _pavadinimas,
        uint256 _kainaWei,
        uint256 _pristatymoKainaWei,
        uint256 _likutis
    ) external returns (uint256) {
        require(bytes(_pavadinimas).length > 0, "Pavadinimas negali buti tuscias");
        require(_kainaWei > 0, "Kaina turi buti didesne uz 0");
        require(_pristatymoKainaWei > 0, "Pristatymo kaina turi buti didesne uz 0");
        require(_likutis > 0, "Likutis turi buti didesnis uz 0");

        uint256 prekesId = kitaPrekesId++;
        prekes[prekesId] = Preke({
            id: prekesId,
            pardavejas: msg.sender,
            pavadinimas: _pavadinimas,
            kainaWei: _kainaWei,
            pristatymoKainaWei: _pristatymoKainaWei,
            likutis: _likutis,
            arAktyvus: true
        });

        emit PrekePaskelbta(
            prekesId,
            msg.sender,
            _pavadinimas,
            _kainaWei,
            _pristatymoKainaWei,
            _likutis
        );
        return prekesId;
    }

    function deaktyvuotiPreke(uint256 _prekesId) external {
        Preke storage preke = prekes[_prekesId];
        require(preke.id != 0, "Preke neegzistuoja");
        require(msg.sender == preke.pardavejas, "Tik pardavejas gali deaktyvuoti");
        require(preke.arAktyvus, "Preke jau neaktyvi");

        preke.arAktyvus = false;
        emit PrekeDeaktyvuota(_prekesId);
    }
}


