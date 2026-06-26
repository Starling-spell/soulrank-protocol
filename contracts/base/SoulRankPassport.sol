// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title  SoulRankPassport
/// @notice Soulbound (non-transferable, ERC-5192) reputation passport for the
///         Base L2. The score is NOT computed here — it is estimated by the
///         SoulRankAIScorer GenLayer Intelligent Contract (an on-chain LLM Risk
///         Analyst under validator consensus) and bridged in by a trusted
///         `attestor` (the relay). Each GenLayer estimate => one attest() call,
///         which mints the wallet's passport on first sight and refreshes its
///         score + metadata on every subsequent call (dynamic SBT).
/// @dev    Self-contained (no external deps) so it deploys as-is to Base
///         Sepolia or Base mainnet via Remix / Hardhat / Foundry.
contract SoulRankPassport {
    // --- ERC-721 metadata ---
    string public constant name = "SoulRank Passport";
    string public constant symbol = "SOUL";

    enum Risk { Low, Medium, High }

    struct Passport {
        uint16  score;          // 0..1000 (GenLayer final_score)
        Risk    risk;           // Low | Medium | High
        string  tier;           // "Bronze".."Diamond"
        uint16  confidenceBps;  // 0..10000
        bytes32 evidenceHash;   // sha256 of the evidence GenLayer scored
        bytes32 decisionHash;   // sha256 of the GenLayer consensus decision
        bytes32 genLayerTx;     // GenLayer L1 tx that produced this score
        string  tokenURI;       // dynamic ERC-721 metadata
        uint64  updatedAt;
        uint32  updateCount;
    }

    /// @notice Calldata payload the relay forwards from the GenLayer attestation.
    struct Attestation {
        uint16  score;
        Risk    risk;
        string  tier;
        uint16  confidenceBps;
        bytes32 evidenceHash;
        bytes32 decisionHash;
        bytes32 genLayerTx;
        string  tokenURI;
    }

    address public owner;
    address public attestor;     // relay bridging GenLayer consensus -> Base
    uint256 public totalMinted;

    mapping(uint256 => address) private _ownerOf;     // tokenId -> wallet
    mapping(address => uint256) private _tokenOf;     // wallet -> tokenId (0 = none)
    mapping(address => Passport) private _passport;
    mapping(address => bool)     public  displayRevoked;

    // --- ERC-721 / ERC-5192 events ---
    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event Locked(uint256 indexed tokenId);               // ERC-5192

    // --- domain events ---
    event PassportMinted(address indexed wallet, uint256 indexed tokenId);
    event ScoreAttested(
        address indexed wallet,
        uint256 indexed tokenId,
        uint16  score,
        Risk    risk,
        string  tier,
        uint16  confidenceBps,
        bytes32 indexed genLayerTx
    );
    event AttestorSet(address indexed attestor);
    event DisplayRevoked(address indexed wallet, bool revoked);

    error NotAuthorized();
    error InvalidWallet();
    error InvalidScore();
    error NotMinted();
    error Soulbound();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotAuthorized();
        _;
    }

    modifier onlyAttestor() {
        if (msg.sender != attestor && msg.sender != owner) revert NotAuthorized();
        _;
    }

    constructor(address initialAttestor) {
        owner = msg.sender;
        attestor = initialAttestor == address(0) ? msg.sender : initialAttestor;
        emit AttestorSet(attestor);
    }

    // ------------------------------------------------------------------ //
    //  Core: bridge a GenLayer-estimated score onto Base as a dynamic SBT  //
    // ------------------------------------------------------------------ //

    /// @notice Mint (first time) or refresh a wallet's soulbound passport with
    ///         the latest GenLayer consensus score. Attestor/owner only.
    function attest(address wallet, Attestation calldata a)
        external
        onlyAttestor
        returns (uint256 tokenId)
    {
        if (wallet == address(0)) revert InvalidWallet();
        if (a.score > 1000 || a.confidenceBps > 10000) revert InvalidScore();

        tokenId = _tokenId(wallet);

        // Mint on first attestation.
        if (_tokenOf[wallet] == 0) {
            _tokenOf[wallet] = tokenId;
            _ownerOf[tokenId] = wallet;
            totalMinted += 1;
            emit Transfer(address(0), wallet, tokenId); // mint
            emit Locked(tokenId);                        // permanently soulbound
            emit PassportMinted(wallet, tokenId);
        }

        Passport storage p = _passport[wallet];
        p.score = a.score;
        p.risk = a.risk;
        p.tier = a.tier;
        p.confidenceBps = a.confidenceBps;
        p.evidenceHash = a.evidenceHash;
        p.decisionHash = a.decisionHash;
        p.genLayerTx = a.genLayerTx;
        p.tokenURI = a.tokenURI;
        p.updatedAt = uint64(block.timestamp);
        p.updateCount += 1;

        emit ScoreAttested(wallet, tokenId, a.score, a.risk, a.tier, a.confidenceBps, a.genLayerTx);
    }

    // ------------------------------- reads ------------------------------- //

    function getPassport(address wallet) external view returns (Passport memory) {
        if (_tokenOf[wallet] == 0) revert NotMinted();
        return _passport[wallet];
    }

    function scoreOf(address wallet) external view returns (uint16) {
        return _passport[wallet].score;
    }

    function isMinted(address wallet) external view returns (bool) {
        return _tokenOf[wallet] != 0;
    }

    /// @notice Gate helper for dApps: true if the wallet's passport exists and
    ///         clears a minimum score with risk no worse than `maxRisk`.
    function meetsThreshold(address wallet, uint16 minScore, Risk maxRisk) external view returns (bool) {
        if (_tokenOf[wallet] == 0) return false;
        Passport storage p = _passport[wallet];
        return p.score >= minScore && uint8(p.risk) <= uint8(maxRisk);
    }

    function tokenIdOf(address wallet) external pure returns (uint256) {
        return _tokenId(wallet);
    }

    // ------------------------------- admin ------------------------------- //

    function setAttestor(address newAttestor) external onlyOwner {
        if (newAttestor == address(0)) revert InvalidWallet();
        attestor = newAttestor;
        emit AttestorSet(newAttestor);
    }

    function transferOwnership(address nextOwner) external onlyOwner {
        if (nextOwner == address(0)) revert InvalidWallet();
        owner = nextOwner;
    }

    /// @notice Holder can hide their passport from public display surfaces.
    function setDisplayRevoked(bool revoked) external {
        if (_tokenOf[msg.sender] == 0) revert NotMinted();
        displayRevoked[msg.sender] = revoked;
        emit DisplayRevoked(msg.sender, revoked);
    }

    // --------------------------- ERC-721 surface --------------------------- //

    function ownerOf(uint256 tokenId) external view returns (address) {
        address o = _ownerOf[tokenId];
        if (o == address(0)) revert NotMinted();
        return o;
    }

    function balanceOf(address wallet) external view returns (uint256) {
        if (wallet == address(0)) revert InvalidWallet();
        return _tokenOf[wallet] == 0 ? 0 : 1;
    }

    function tokenURI(uint256 tokenId) external view returns (string memory) {
        address o = _ownerOf[tokenId];
        if (o == address(0)) revert NotMinted();
        return _passport[o].tokenURI;
    }

    /// @notice ERC-5192: all SoulRank passports are permanently locked.
    function locked(uint256 tokenId) external view returns (bool) {
        if (_ownerOf[tokenId] == address(0)) revert NotMinted();
        return true;
    }

    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return
            interfaceId == 0x80ac58cd || // ERC-721
            interfaceId == 0x5b5e139f || // ERC-721 Metadata
            interfaceId == 0xb45a3c0e || // ERC-5192 (soulbound)
            interfaceId == 0x01ffc9a7;   // ERC-165
    }

    // --- soulbound: every transfer/approval path reverts ---
    function approve(address, uint256) external pure { revert Soulbound(); }
    function setApprovalForAll(address, bool) external pure { revert Soulbound(); }
    function getApproved(uint256) external pure returns (address) { return address(0); }
    function isApprovedForAll(address, address) external pure returns (bool) { return false; }
    function transferFrom(address, address, uint256) external pure { revert Soulbound(); }
    function safeTransferFrom(address, address, uint256) external pure { revert Soulbound(); }
    function safeTransferFrom(address, address, uint256, bytes calldata) external pure { revert Soulbound(); }

    // --- internal ---
    function _tokenId(address wallet) internal pure returns (uint256) {
        // Deterministic 1:1 wallet -> tokenId (never zero for a valid wallet).
        return uint256(uint160(wallet));
    }
}
