// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ScoreRegistry
/// @notice Stores latest and historical SoulRank consensus score results.
contract ScoreRegistry {
    struct ScoreResult {
        uint16 score;
        string tier;
        string sybilRisk;
        uint16 confidenceBps;
        string evidenceHash;
        string metadataURI;
        bytes32 genLayerTxHash;
        bool metadataUpdateAllowed;
        uint64 updatedAt;
    }

    address public owner;
    address public scoreSubmitter;

    mapping(address => ScoreResult) private _latest;
    mapping(address => ScoreResult[]) private _history;

    event ScoreSubmitterSet(address indexed submitter);
    event ScoreResultSubmitted(
        address indexed wallet,
        uint16 score,
        string tier,
        string sybilRisk,
        uint16 confidenceBps,
        string evidenceHash,
        bytes32 indexed genLayerTxHash,
        bool metadataUpdateAllowed
    );

    error NotAuthorized();
    error InvalidWallet();
    error InvalidScore();
    error NoScore();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotAuthorized();
        _;
    }

    modifier onlySubmitter() {
        if (msg.sender != owner && msg.sender != scoreSubmitter) revert NotAuthorized();
        _;
    }

    constructor(address initialSubmitter) {
        owner = msg.sender;
        scoreSubmitter = initialSubmitter == address(0) ? msg.sender : initialSubmitter;
    }

    function setScoreSubmitter(address submitter) external onlyOwner {
        if (submitter == address(0)) revert InvalidWallet();
        scoreSubmitter = submitter;
        emit ScoreSubmitterSet(submitter);
    }

    function submitScoreResult(address wallet, ScoreResult calldata result) external onlySubmitter {
        if (wallet == address(0)) revert InvalidWallet();
        if (result.score > 1000 || result.confidenceBps > 10000) revert InvalidScore();

        ScoreResult memory stored = ScoreResult({
            score: result.score,
            tier: result.tier,
            sybilRisk: result.sybilRisk,
            confidenceBps: result.confidenceBps,
            evidenceHash: result.evidenceHash,
            metadataURI: result.metadataURI,
            genLayerTxHash: result.genLayerTxHash,
            metadataUpdateAllowed: result.metadataUpdateAllowed,
            updatedAt: uint64(block.timestamp)
        });

        _latest[wallet] = stored;
        _history[wallet].push(stored);

        emit ScoreResultSubmitted(
            wallet,
            stored.score,
            stored.tier,
            stored.sybilRisk,
            stored.confidenceBps,
            stored.evidenceHash,
            stored.genLayerTxHash,
            stored.metadataUpdateAllowed
        );
    }

    function getLatestScore(address wallet) external view returns (ScoreResult memory) {
        if (_latest[wallet].updatedAt == 0) revert NoScore();
        return _latest[wallet];
    }

    function getScoreHistory(address wallet) external view returns (ScoreResult[] memory) {
        return _history[wallet];
    }

    function isScoreValid(address wallet) external view returns (bool) {
        ScoreResult memory latest = _latest[wallet];
        return latest.updatedAt != 0 && latest.score <= 1000 && latest.confidenceBps > 0 && latest.metadataUpdateAllowed;
    }

    function transferOwnership(address nextOwner) external onlyOwner {
        if (nextOwner == address(0)) revert InvalidWallet();
        owner = nextOwner;
    }
}
