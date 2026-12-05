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
        uint256 gavimoDeadline;
    }

    uint256 public constant PATVIRTINIMO_LAIKAS = 1 days;
    uint256 public constant PRISTATYMO_LAIKAS = 7 days;
    uint256 public constant GAVIMO_LAIKAS = 3 days;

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
    event UzsakymasPristatytas(
        uint256 indexed uzsakymoId,
        uint256 gavimoDeadline
    );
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

    function sukurtiUzsakyma(
        prekiuKiekis[] calldata _prekes
    ) external payable returns (uint256) {
        require(_prekes.length > 0, "Krepselis tuscias");

        Preke storage pirmaPreke = prekes[_prekes[0].prekesId];
        require(pirmaPreke.id != 0, "Preke neegzistuoja");

        address pardavejas = pirmaPreke.pardavejas;
        require(msg.sender != pardavejas, "Pardavejas negali pirkti is saves");

        uint256 prekiuSuma = 0;
        uint256 pristatymas = 0;

        for (uint256 i = 0; i < _prekes.length; i++) {
            require(_prekes[i].kiekis > 0, "Kiekis turi buti didesnis uz 0");
            Preke storage p = prekes[_prekes[i].prekesId];

            require(p.id != 0 && p.arAktyvus, "Preke neprieinama");
            require(p.pardavejas == pardavejas, "Visos prekes turi buti to paties pardavejo");
            require(p.likutis >= _prekes[i].kiekis, "Nepakanka prekes likucio");

            p.likutis -= _prekes[i].kiekis;
            prekiuSuma += p.kainaWei * _prekes[i].kiekis;

            if (p.pristatymoKainaWei > pristatymas) {
                pristatymas = p.pristatymoKainaWei;
            }
        }

        require(msg.value == prekiuSuma + pristatymas, "Neteisinga sumoketa suma wei");

        uint256 uzsakymoId = kitoUzsakymoId++;
        Uzsakymas storage u = uzsakymai[uzsakymoId];
        u.id = uzsakymoId;
        u.pirkejas = msg.sender;
        u.pardavejas = pardavejas;
        u.statusas = Statusas.Sumoketa;
        u.sumaWei = prekiuSuma;
        u.pristatymoKainaWei = pristatymas;
        u.patvirtinimoDeadline = block.timestamp + PATVIRTINIMO_LAIKAS;

        // Kopijuojame krepselio elementus i storage masyva
        for (uint256 i = 0; i < _prekes.length; i++) {
            u.prekes.push(_prekes[i]);
        }

        emit UzsakymasSukurtas(uzsakymoId, msg.sender, pardavejas, msg.value);
        return uzsakymoId;
    }

    function patvirtintiUzsakyma(uint256 _uzsakymoId, address _kurjeris) external {
        Uzsakymas storage u = uzsakymai[_uzsakymoId];
        require(u.id != 0, "Uzsakymas neegzistuoja");
        require(msg.sender == u.pardavejas, "Tik pardavejas gali patvirtinti");
        require(u.statusas == Statusas.Sumoketa, "Netinkama uzsakymo busena");
        require(block.timestamp <= u.patvirtinimoDeadline, "Patvirtinimo laikas baigesi");
        require(
            _kurjeris != address(0) &&
            _kurjeris != u.pirkejas &&
            _kurjeris != u.pardavejas,
            "Netinkamas kurjerio adresas"
        );

        u.kurjeris = _kurjeris;
        u.pristatymoDeadline = block.timestamp + PRISTATYMO_LAIKAS;
        u.statusas = Statusas.Patvirtinta;

        emit UzsakymasPatvirtintas(_uzsakymoId, _kurjeris, u.pristatymoDeadline);
    }

    function pazymetiPristatyta(uint256 _uzsakymoId) external {
        Uzsakymas storage u = uzsakymai[_uzsakymoId];
        require(u.id != 0, "Uzsakymas neegzistuoja");
        require(msg.sender == u.kurjeris, "Tik paskirtas kurjeris gali pazymeti");
        require(u.statusas == Statusas.Patvirtinta, "Uzsakymas dar nepatvirtintas");

        u.statusas = Statusas.Pristatyta;
        u.gavimoDeadline = block.timestamp + GAVIMO_LAIKAS;

        emit UzsakymasPristatytas(_uzsakymoId, u.gavimoDeadline);
    }

    function patvirtintiGavima(uint256 _uzsakymoId) external {
        Uzsakymas storage u = uzsakymai[_uzsakymoId];
        require(u.id != 0, "Uzsakymas neegzistuoja");
        require(msg.sender == u.pirkejas, "Tik pirkejas gali patvirtinti gavima");
        require(u.statusas == Statusas.Pristatyta, "Preke dar nepristatyta");

        u.statusas = Statusas.Ivykdyta;
        likuciaiAtsiemimui[u.pardavejas] += u.sumaWei;
        likuciaiAtsiemimui[u.kurjeris] += u.pristatymoKainaWei;

        emit UzsakymasIvykdytas(_uzsakymoId);
    }

    function uzbaigtiDelTermino(uint256 _uzsakymoId) external {
        Uzsakymas storage u = uzsakymai[_uzsakymoId];
        require(u.id != 0, "Uzsakymas neegzistuoja");
        require(
            msg.sender == u.pardavejas || msg.sender == u.kurjeris,
            "Tik pardavejas arba kurjeris gali uzbaigti"
        );
        require(u.statusas == Statusas.Pristatyta, "Preke dar nepristatyta");
        require(block.timestamp > u.gavimoDeadline, "Gavimo patvirtinimo laikas dar nepasibaige");

        u.statusas = Statusas.Ivykdyta;
        likuciaiAtsiemimui[u.pardavejas] += u.sumaWei;
        likuciaiAtsiemimui[u.kurjeris] += u.pristatymoKainaWei;

        emit UzsakymasIvykdytas(_uzsakymoId);
    }

    function atsauktiUzsakyma(uint256 _uzsakymoId) external {
        Uzsakymas storage u = uzsakymai[_uzsakymoId];
        require(u.id != 0, "Uzsakymas neegzistuoja");
        require(msg.sender == u.pirkejas, "Tik pirkejas gali atsaukti");
        require(u.statusas == Statusas.Sumoketa, "Patvirtinto uzsakymo atsaukti negalima");

        u.statusas = Statusas.Atsaukta;
        for (uint256 i = 0; i < u.prekes.length; i++) {
            prekes[u.prekes[i].prekesId].likutis += u.prekes[i].kiekis;
        }
        likuciaiAtsiemimui[u.pirkejas] += u.sumaWei + u.pristatymoKainaWei;

        emit UzsakymasAtsauktas(_uzsakymoId);
    }

    function susigrazintiDelTermino(uint256 _uzsakymoId) external {
        Uzsakymas storage u = uzsakymai[_uzsakymoId];
        require(u.id != 0, "Uzsakymas neegzistuoja");
        require(msg.sender == u.pirkejas, "Tik pirkejas gali susigrazinti lesas");

        bool praleistasPatvirtinimas = (
            u.statusas == Statusas.Sumoketa &&
            block.timestamp > u.patvirtinimoDeadline
        );
        bool praleistasPristatymas = (
            u.statusas == Statusas.Patvirtinta &&
            block.timestamp > u.pristatymoDeadline
        );
        require(praleistasPatvirtinimas || praleistasPristatymas, "Terminas dar nepasibaige");

        u.statusas = Statusas.Atsaukta;
        for (uint256 i = 0; i < u.prekes.length; i++) {
            prekes[u.prekes[i].prekesId].likutis += u.prekes[i].kiekis;
        }
        likuciaiAtsiemimui[u.pirkejas] += u.sumaWei + u.pristatymoKainaWei;

        emit UzsakymasAtsauktas(_uzsakymoId);
    }

    function atsiimtiLesas() external {
        uint256 suma = likuciaiAtsiemimui[msg.sender];
        require(suma > 0, "Nera lesu atsiemimui");

        // Nunuliname balansa pries pervedima (Checks-Effects-Interactions)
        likuciaiAtsiemimui[msg.sender] = 0;

        (bool pavyko, ) = payable(msg.sender).call{value: suma}("");
        require(pavyko, "ETH pervedimas nepavyko");

        emit LesosAtsiimtos(msg.sender, suma);
    }

    function gautiUzsakymoPrekes(
        uint256 _uzsakymoId
    ) external view returns (prekiuKiekis[] memory) {
        return uzsakymai[_uzsakymoId].prekes;
    }
}