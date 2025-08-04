#!/usr/bin/env node
const cdk = require('aws-cdk-lib');
const { TamIntelligenceStack } = require('./tam-intelligence-stack');

const app = new cdk.App();

// Get deployment parameters
const accountId = app.node.tryGetContext('account') || '730623626642';
const region = app.node.tryGetContext('region') || 'us-east-1';
const environment = app.node.tryGetContext('environment') || 'dev';

new TamIntelligenceStack(app, `TamIntelligenceAssistantV2-${environment}`, {
  env: {
    account: accountId,
    region: region
  },
  environment,
  tags: {
    Project: 'TAM Intelligence Assistant v2',
    Environment: environment,
    Owner: 'batramc',
    CostCenter: 'TAM',
    Version: '2.0.0'
  }
});

app.synth();
