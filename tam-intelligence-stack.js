const cdk = require('aws-cdk-lib');
const lambda = require('aws-cdk-lib/aws-lambda');
const apigateway = require('aws-cdk-lib/aws-apigateway');
const iam = require('aws-cdk-lib/aws-iam');
const logs = require('aws-cdk-lib/aws-logs');
const dynamodb = require('aws-cdk-lib/aws-dynamodb');
const s3 = require('aws-cdk-lib/aws-s3');
const cloudfront = require('aws-cdk-lib/aws-cloudfront');
const origins = require('aws-cdk-lib/aws-cloudfront-origins');
const { Construct } = require('constructs');

class TamIntelligenceStack extends cdk.Stack {
  constructor(scope, id, props) {
    super(scope, id, props);

    const { environment } = props;

    // DynamoDB Tables
    const conversationsTable = new dynamodb.Table(this, 'ConversationsTable', {
      tableName: `tam-intelligence-conversations-${environment}`,
      partitionKey: { name: 'conversationId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'timestamp', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      encryption: dynamodb.TableEncryption.AWS_MANAGED,
      pointInTimeRecovery: true,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      timeToLiveAttribute: 'ttl'
    });

    const analyticsTable = new dynamodb.Table(this, 'AnalyticsTable', {
      tableName: `tam-intelligence-analytics-${environment}`,
      partitionKey: { name: 'accountId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'timestamp', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      encryption: dynamodb.TableEncryption.AWS_MANAGED,
      pointInTimeRecovery: true,
      removalPolicy: cdk.RemovalPolicy.DESTROY
    });

    // S3 Bucket for static website hosting
    const websiteBucket = new s3.Bucket(this, 'WebsiteBucket', {
      bucketName: `tam-intelligence-web-${environment}-${props.env.account}`,
      websiteIndexDocument: 'index.html',
      websiteErrorDocument: 'error.html',
      publicReadAccess: true,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ACLS,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true
    });

    // CloudWatch Log Groups
    const apiLogGroup = new logs.LogGroup(this, 'ApiLogGroup', {
      logGroupName: `/aws/lambda/tam-intelligence-api-${environment}`,
      retention: logs.RetentionDays.ONE_MONTH,
      removalPolicy: cdk.RemovalPolicy.DESTROY
    });

    const orchestratorLogGroup = new logs.LogGroup(this, 'OrchestratorLogGroup', {
      logGroupName: `/aws/lambda/tam-intelligence-orchestrator-${environment}`,
      retention: logs.RetentionDays.ONE_MONTH,
      removalPolicy: cdk.RemovalPolicy.DESTROY
    });

    // IAM Role for Lambda Functions
    const lambdaExecutionRole = new iam.Role(this, 'LambdaExecutionRole', {
      assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaBasicExecutionRole')
      ],
      inlinePolicies: {
        TamIntelligencePolicy: new iam.PolicyDocument({
          statements: [
            // DynamoDB permissions
            new iam.PolicyStatement({
              effect: iam.Effect.ALLOW,
              actions: [
                'dynamodb:GetItem',
                'dynamodb:PutItem',
                'dynamodb:Query',
                'dynamodb:Scan',
                'dynamodb:UpdateItem',
                'dynamodb:DeleteItem'
              ],
              resources: [
                conversationsTable.tableArn,
                analyticsTable.tableArn,
                `${conversationsTable.tableArn}/*`,
                `${analyticsTable.tableArn}/*`
              ]
            }),
            // Bedrock permissions
            new iam.PolicyStatement({
              effect: iam.Effect.ALLOW,
              actions: [
                'bedrock:InvokeModel',
                'bedrock:InvokeModelWithResponseStream'
              ],
              resources: [
                `arn:aws:bedrock:${props.env.region}::foundation-model/anthropic.claude-3-sonnet-20240229-v1:0`,
                `arn:aws:bedrock:${props.env.region}::foundation-model/anthropic.claude-3-haiku-20240307-v1:0`,
                `arn:aws:bedrock:${props.env.region}::foundation-model/amazon.titan-text-express-v1`
              ]
            }),
            // AWS Services permissions for agents
            new iam.PolicyStatement({
              effect: iam.Effect.ALLOW,
              actions: [
                'ce:GetCostAndUsage',
                'ce:GetUsageAndCosts',
                'ce:GetRightsizingRecommendation',
                'ce:GetSavingsUtilization',
                'ce:GetReservationCoverage',
                'ce:GetReservationPurchaseRecommendation',
                'ce:GetReservationUtilization',
                'compute-optimizer:GetRecommendationSummaries',
                'compute-optimizer:GetEC2InstanceRecommendations',
                'compute-optimizer:GetEBSVolumeRecommendations',
                'compute-optimizer:GetLambdaFunctionRecommendations',
                'health:DescribeEvents',
                'health:DescribeEventDetails',
                'health:DescribeAffectedEntities',
                'support:DescribeTrustedAdvisorChecks',
                'support:DescribeTrustedAdvisorCheckResult',
                'support:DescribeCases',
                'support:DescribeCommunications',
                'cur:DescribeReportDefinitions',
                'cur:GetUsageAndCosts',
                'organizations:ListAccounts',
                'organizations:DescribeAccount',
                's3:GetObject',
                's3:ListBucket'
              ],
              resources: ['*']
            }),
            // CloudWatch Logs permissions
            new iam.PolicyStatement({
              effect: iam.Effect.ALLOW,
              actions: [
                'logs:CreateLogGroup',
                'logs:CreateLogStream',
                'logs:PutLogEvents',
                'logs:DescribeLogStreams',
                'logs:DescribeLogGroups'
              ],
              resources: [
                `arn:aws:logs:${props.env.region}:${props.env.account}:*`
              ]
            })
          ]
        })
      }
    });

    // Main API Lambda Function
    const apiFunction = new lambda.Function(this, 'ApiFunction', {
      functionName: `tam-intelligence-api-${environment}`,
      runtime: lambda.Runtime.NODEJS_18_X,
      handler: 'index.handler',
      code: lambda.Code.fromAsset('../src'),
      role: lambdaExecutionRole,
      timeout: cdk.Duration.minutes(15),
      memorySize: 1024,
      logGroup: apiLogGroup,
      environment: {
        NODE_ENV: environment,
        CONVERSATIONS_TABLE: conversationsTable.tableName,
        ANALYTICS_TABLE: analyticsTable.tableName,
        AWS_ACCOUNT_ID: props.env.account,
        AWS_REGION: props.env.region,
        LOG_LEVEL: environment === 'prod' ? 'info' : 'debug'
      },
      reservedConcurrentExecutions: environment === 'prod' ? 100 : 10
    });

    // Orchestrator Lambda Function
    const orchestratorFunction = new lambda.Function(this, 'OrchestratorFunction', {
      functionName: `tam-intelligence-orchestrator-${environment}`,
      runtime: lambda.Runtime.NODEJS_18_X,
      handler: 'orchestrator/index.handler',
      code: lambda.Code.fromAsset('../src'),
      role: lambdaExecutionRole,
      timeout: cdk.Duration.minutes(15),
      memorySize: 2048,
      logGroup: orchestratorLogGroup,
      environment: {
        NODE_ENV: environment,
        CONVERSATIONS_TABLE: conversationsTable.tableName,
        ANALYTICS_TABLE: analyticsTable.tableName,
        AWS_ACCOUNT_ID: props.env.account,
        AWS_REGION: props.env.region,
        LOG_LEVEL: environment === 'prod' ? 'info' : 'debug',
        BEDROCK_MODEL_ID: 'anthropic.claude-3-sonnet-20240229-v1:0',
        MCP_ENABLED: 'true'
      },
      reservedConcurrentExecutions: environment === 'prod' ? 50 : 5
    });

    // API Gateway
    const api = new apigateway.RestApi(this, 'TamIntelligenceApi', {
      restApiName: `tam-intelligence-api-${environment}`,
      description: `TAM Intelligence Assistant v2 API - ${environment}`,
      defaultCorsPreflightOptions: {
        allowOrigins: environment === 'prod' 
          ? [`https://${websiteBucket.bucketDomainName}`] 
          : apigateway.Cors.ALL_ORIGINS,
        allowMethods: apigateway.Cors.ALL_METHODS,
        allowHeaders: ['Content-Type', 'X-Amz-Date', 'Authorization', 'X-Api-Key', 'X-Amz-Security-Token']
      },
      cloudWatchRole: true,
      deployOptions: {
        stageName: environment,
        throttlingRateLimit: environment === 'prod' ? 1000 : 100,
        throttlingBurstLimit: environment === 'prod' ? 2000 : 200,
        loggingLevel: apigateway.MethodLoggingLevel.INFO,
        dataTraceEnabled: environment !== 'prod',
        metricsEnabled: true
      }
    });

    // API Gateway Integrations
    const apiIntegration = new apigateway.LambdaIntegration(apiFunction, {
      proxy: true,
      allowTestInvoke: environment !== 'prod'
    });

    const orchestratorIntegration = new apigateway.LambdaIntegration(orchestratorFunction, {
      proxy: true,
      allowTestInvoke: environment !== 'prod'
    });

    // API Routes
    const v2 = api.root.addResource('v2');
    
    // Main analysis endpoint
    const analyze = v2.addResource('analyze');
    analyze.addMethod('POST', orchestratorIntegration, {
      authorizationType: apigateway.AuthorizationType.AWS_IAM
    });

    // Health check endpoint
    const health = v2.addResource('health');
    health.addMethod('GET', apiIntegration);

    // Conversations endpoint
    const conversations = v2.addResource('conversations');
    conversations.addMethod('GET', apiIntegration);
    conversations.addMethod('POST', apiIntegration);
    
    const conversationId = conversations.addResource('{conversationId}');
    conversationId.addMethod('GET', apiIntegration);
    conversationId.addMethod('PUT', apiIntegration);
    conversationId.addMethod('DELETE', apiIntegration);

    // Analytics endpoint
    const analytics = v2.addResource('analytics');
    analytics.addMethod('GET', apiIntegration);

    // CloudFront Distribution for web hosting
    const distribution = new cloudfront.Distribution(this, 'WebDistribution', {
      defaultBehavior: {
        origin: new origins.S3Origin(websiteBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        compress: true
      },
      additionalBehaviors: {
        '/api/*': {
          origin: new origins.RestApiOrigin(api),
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
          cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL
        }
      },
      defaultRootObject: 'index.html',
      errorResponses: [
        {
          httpStatus: 404,
          responseHttpStatus: 200,
          responsePagePath: '/index.html',
          ttl: cdk.Duration.minutes(5)
        }
      ],
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
      enabled: true,
      comment: `TAM Intelligence Assistant v2 - ${environment}`
    });

    // Outputs
    new cdk.CfnOutput(this, 'ApiUrl', {
      value: api.url,
      description: 'API Gateway URL',
      exportName: `TamIntelligenceApiUrl-${environment}`
    });

    new cdk.CfnOutput(this, 'WebsiteUrl', {
      value: `https://${distribution.distributionDomainName}`,
      description: 'CloudFront Distribution URL',
      exportName: `TamIntelligenceWebUrl-${environment}`
    });

    new cdk.CfnOutput(this, 'WebsiteBucket', {
      value: websiteBucket.bucketName,
      description: 'S3 Bucket for website hosting',
      exportName: `TamIntelligenceWebBucket-${environment}`
    });

    new cdk.CfnOutput(this, 'ConversationsTable', {
      value: conversationsTable.tableName,
      description: 'DynamoDB table for conversations',
      exportName: `TamIntelligenceConversationsTable-${environment}`
    });

    new cdk.CfnOutput(this, 'AnalyticsTable', {
      value: analyticsTable.tableName,
      description: 'DynamoDB table for analytics',
      exportName: `TamIntelligenceAnalyticsTable-${environment}`
    });
  }
}

module.exports = { TamIntelligenceStack };
